package com.airporttransfer.booking;

import com.airporttransfer.booking.BookingDtos.BookingDto;
import com.airporttransfer.booking.BookingDtos.BookingQuoteDto;
import com.airporttransfer.booking.BookingDtos.BookingsCreatedDto;
import com.airporttransfer.booking.BookingDtos.CreateBookingRequest;
import com.airporttransfer.booking.BookingDtos.CreatePackRequest;
import com.airporttransfer.booking.BookingDtos.PackLegRequest;
import com.airporttransfer.booking.BookingDtos.UpdateBookingRequest;
import com.airporttransfer.catalog.Airport;
import com.airporttransfer.catalog.AirportRepository;
import com.airporttransfer.catalog.VehicleType;
import com.airporttransfer.catalog.VehicleTypeRepository;
import com.airporttransfer.catalog.Zone;
import com.airporttransfer.catalog.ZoneRepository;
import com.airporttransfer.common.ApiException;
import com.airporttransfer.pricing.PricingDtos.QuoteDto;
import com.airporttransfer.user.Role;
import com.airporttransfer.user.User;
import com.airporttransfer.user.UserService;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Booking rules. Controllers only translate HTTP; ownership is checked here (a customer sees only their own). */
@Service
public class BookingService {

    /** Card payments arrive with step 5; until then a card booking could never be paid, so it is refused. */
    static final Set<PaymentMethod> ENABLED_PAYMENT_METHODS = Set.of(PaymentMethod.CASH);

    private final BookingRepository bookings;
    private final AirportRepository airports;
    private final ZoneRepository zones;
    private final VehicleTypeRepository vehicleTypes;
    private final BookingPricingService pricing;
    private final BookingWorkflowService workflow;
    private final ReferenceGenerator references;
    private final BookingMapper mapper;
    private final UserService users;
    private final ApplicationEventPublisher events;
    private final BookingStatusService statuses;
    private final CancellationPolicy cancellation;

    public BookingService(BookingRepository bookings, AirportRepository airports, ZoneRepository zones,
                          VehicleTypeRepository vehicleTypes, BookingPricingService pricing,
                          BookingWorkflowService workflow, ReferenceGenerator references, BookingMapper mapper,
                          UserService users, ApplicationEventPublisher events,
                          BookingStatusService statuses, CancellationPolicy cancellation) {
        this.bookings = bookings;
        this.airports = airports;
        this.zones = zones;
        this.vehicleTypes = vehicleTypes;
        this.pricing = pricing;
        this.workflow = workflow;
        this.references = references;
        this.mapper = mapper;
        this.users = users;
        this.events = events;
        this.statuses = statuses;
        this.cancellation = cancellation;
    }

    @Transactional
    public BookingsCreatedDto create(Long customerId, CreateBookingRequest request) {
        Instant now = Instant.now();
        boolean roundTrip = request.returnPickupAt() != null;
        if (!request.pickupAt().isAfter(now)) {
            throw ApiException.badRequest("PICKUP_IN_PAST", "The pickup time must be in the future");
        }
        if (roundTrip && !request.returnPickupAt().isAfter(request.pickupAt())) {
            throw ApiException.badRequest("RETURN_BEFORE_OUTBOUND", "The return must be after the first trip");
        }
        if (roundTrip && (request.returnFlightNumber() == null || request.returnFlightNumber().isBlank())) {
            throw ApiException.badRequest("RETURN_FLIGHT_REQUIRED", "The return flight number is required for a round trip");
        }
        if (!ENABLED_PAYMENT_METHODS.contains(request.paymentMethod())) {
            throw ApiException.badRequest("PAYMENT_METHOD_NOT_AVAILABLE",
                "This payment method is not available yet");
        }

        User customer = users.getActive(customerId);
        Airport airport = airports.findByIdAndActiveTrue(request.airportId())
            .orElseThrow(() -> ApiException.notFound("AIRPORT_NOT_FOUND", "Unknown or inactive airport"));
        Zone zone = zones.findByIdAndActiveTrue(request.zoneId())
            .orElseThrow(() -> ApiException.notFound("ZONE_NOT_FOUND", "Unknown or inactive zone"));
        VehicleType vehicle = vehicleTypes.findByIdAndActiveTrue(request.vehicleTypeId())
            .orElseThrow(() -> ApiException.notFound("VEHICLE_TYPE_NOT_FOUND", "Unknown or inactive vehicle type"));
        if (request.passengers() > vehicle.getMaxPassengers()) {
            throw ApiException.badRequest("VEHICLE_CAPACITY_EXCEEDED",
                "This vehicle carries at most " + vehicle.getMaxPassengers() + " passengers");
        }

        // One quote for both legs: same rate, same rounding, same snapshot.
        BookingQuoteDto quote = pricing.quote(airport.getId(), zone.getId(), vehicle.getId(),
            request.currency(), roundTrip ? 2 : 1);
        QuoteDto leg = quote.leg();

        UUID groupId = roundTrip ? UUID.randomUUID() : null;
        int luggage = request.luggageCount() == null ? 0 : request.luggageCount();
        String address = request.address().trim();
        String notes = blankToNull(request.notes());
        String terminal = checkedTerminal(airport, request.terminal());

        List<Booking> legs = roundTrip
            ? List.of(
                build(groupId, customerId, airport, request.direction(), zone, address,
                    request.flightNumber(), request.pickupAt(), request.passengers(), request.paymentMethod(),
                    luggage, vehicle, notes, leg, terminal),
                build(groupId, customerId, airport, request.direction().opposite(), zone, address,
                    request.returnFlightNumber(), request.returnPickupAt(), request.passengers(),
                    request.paymentMethod(), luggage, vehicle, notes, leg, terminal))
            : List.of(build(groupId, customerId, airport, request.direction(), zone, address,
                request.flightNumber(), request.pickupAt(), request.passengers(), request.paymentMethod(),
                luggage, vehicle, notes, leg, terminal));

        return saveAll(customer, groupId, legs);
    }

    /**
     * Books a pack: several one-way trips (any airports, any vehicles) in chronological order, linked by one group id
     * and charged in one currency. Every leg is priced like a normal booking, so the total is the sum of the legs.
     */
    @Transactional
    public BookingsCreatedDto createPack(Long customerId, CreatePackRequest request) {
        if (!ENABLED_PAYMENT_METHODS.contains(request.paymentMethod())) {
            throw ApiException.badRequest("PAYMENT_METHOD_NOT_AVAILABLE", "This payment method is not available yet");
        }
        Instant previous = Instant.now();
        boolean first = true;
        for (PackLegRequest leg : request.legs()) {
            if (!leg.pickupAt().isAfter(previous)) {
                throw first
                    ? ApiException.badRequest("PICKUP_IN_PAST", "The pickup time must be in the future")
                    : ApiException.badRequest("LEGS_OUT_OF_ORDER", "The trips of a pack must follow each other in time");
            }
            previous = leg.pickupAt();
            first = false;
        }

        User customer = users.getActive(customerId);
        UUID groupId = UUID.randomUUID();
        List<Booking> legs = new ArrayList<>();
        for (PackLegRequest l : request.legs()) {
            Airport airport = airports.findByIdAndActiveTrue(l.airportId())
                .orElseThrow(() -> ApiException.notFound("AIRPORT_NOT_FOUND", "Unknown or inactive airport"));
            Zone zone = zones.findByIdAndActiveTrue(l.zoneId())
                .orElseThrow(() -> ApiException.notFound("ZONE_NOT_FOUND", "Unknown or inactive zone"));
            VehicleType vehicle = vehicleTypes.findByIdAndActiveTrue(l.vehicleTypeId())
                .orElseThrow(() -> ApiException.notFound("VEHICLE_TYPE_NOT_FOUND", "Unknown or inactive vehicle type"));
            if (l.passengers() > vehicle.getMaxPassengers()) {
                throw ApiException.badRequest("VEHICLE_CAPACITY_EXCEEDED",
                    "This vehicle carries at most " + vehicle.getMaxPassengers() + " passengers");
            }
            QuoteDto leg = pricing.quote(airport.getId(), zone.getId(), vehicle.getId(), request.currency(), 1).leg();
            legs.add(build(groupId, customerId, airport, l.direction(), zone, l.address().trim(), l.flightNumber(),
                l.pickupAt(), l.passengers(), request.paymentMethod(), l.luggageCount() == null ? 0 : l.luggageCount(),
                vehicle, blankToNull(l.notes()), leg, checkedTerminal(airport, l.terminal())));
        }
        return saveAll(customer, groupId, legs);
    }

    private BookingsCreatedDto saveAll(User customer, UUID groupId, List<Booking> legs) {
        String language = language(LocaleContextHolder.getLocale());
        legs.forEach(l -> l.setCustomerLanguage(language));
        List<Booking> saved = bookings.saveAllAndFlush(legs);
        Actor actor = new Actor(customer.getId(), Role.CUSTOMER);
        saved.forEach(b -> workflow.recordCreated(b, actor));
        List<BookingDto> created = saved.stream().map(mapper::toDto).toList();
        events.publishEvent(new BookingsCreatedEvent(customer.getEmail(), customer.getFullName(),
            LocaleContextHolder.getLocale(), created, customer.isGuest()));
        return new BookingsCreatedDto(groupId, created);
    }

    @Transactional(readOnly = true)
    public List<BookingDto> listMine(Long customerId) {
        return bookings.findByCustomerIdOrderByPickupAtDescIdDesc(customerId).stream().map(mapper::toDto).toList();
    }

    @Transactional(readOnly = true)
    public BookingDto getMine(Long customerId, Long id) {
        return mapper.toDto(findMine(customerId, id));
    }

    /**
     * Edits address, flight, pickup time, luggage and notes while the booking is PENDING or CONFIRMED.
     * In a round trip the outbound leg (created first) must stay before the return leg.
     */
    @Transactional
    public BookingDto update(Long customerId, Long id, UpdateBookingRequest request) {
        Booking booking = findMine(customerId, id);
        if (!statuses.isCustomerEditable(booking.getStatus())) {
            throw ApiException.conflict("BOOKING_NOT_EDITABLE",
                "A booking can only be edited while it is PENDING or CONFIRMED");
        }
        if (!request.pickupAt().isAfter(Instant.now())) {
            throw ApiException.badRequest("PICKUP_IN_PAST", "The pickup time must be in the future");
        }
        if (booking.getGroupId() != null) {
            for (Booking other : bookings.findByGroupIdAndIdNot(booking.getGroupId(), booking.getId())) {
                boolean thisIsOutbound = booking.getId() < other.getId();
                boolean ordered = thisIsOutbound ? request.pickupAt().isBefore(other.getPickupAt())
                    : request.pickupAt().isAfter(other.getPickupAt());
                if (!ordered) {
                    throw ApiException.badRequest("RETURN_BEFORE_OUTBOUND", "The return must be after the first trip");
                }
            }
        }
        booking.applyCustomerEdit(request.address().trim(), normalizeFlight(request.flightNumber()),
            request.pickupAt(), request.luggageCount(), blankToNull(request.notes()));
        workflow.recordEdited(booking, new Actor(customerId, Role.CUSTOMER), "Details edited by the customer");
        return mapper.toDto(booking);
    }

    /** Cancels one of the customer's own bookings; legal only before IN_PROGRESS (see BookingStatusService). */
    @Transactional
    public BookingDto cancel(Long customerId, Long id) {
        Booking booking = findMine(customerId, id);
        if (statuses.canTransition(booking.getStatus(), BookingStatus.CANCELLED)
            && !cancellation.isFree(booking, Instant.now())) {
            throw ApiException.conflict("CANCELLATION_TOO_LATE",
                "Free cancellation is over; contact us to cancel this booking");
        }
        workflow.changeStatus(booking, BookingStatus.CANCELLED, new Actor(customerId, Role.CUSTOMER), null);
        return mapper.toDto(booking);
    }

    /** Someone else's booking looks exactly like a missing one, so ids cannot be probed. */
    private Booking findMine(Long customerId, Long id) {
        return bookings.findByIdAndCustomerId(id, customerId)
            .orElseThrow(() -> ApiException.notFound("BOOKING_NOT_FOUND", "Booking not found"));
    }

    private Booking build(UUID groupId, Long customerId, Airport airport, TripDirection direction, Zone zone,
                          String address, String flightNumber, Instant pickupAt, int passengers,
                          PaymentMethod paymentMethod, int luggage, VehicleType vehicle, String notes,
                          QuoteDto leg, String terminal) {
        String reference = references.nextFree(bookings::existsByReference);
        Booking booking = new Booking(reference, groupId, customerId, airport, direction, zone, address,
            normalizeFlight(flightNumber), pickupAt, passengers, luggage, vehicle, notes,
            leg.priceTnd(), leg.currency(), leg.exchangeRate(), leg.amount(), leg.demo(),
            paymentMethod);
        booking.setTerminal(terminal);
        return booking;
    }

    /** A terminal is optional, but when given it must be one the airport lists. */
    private static String checkedTerminal(Airport airport, String terminal) {
        String value = blankToNull(terminal);
        if (value == null) {
            return null;
        }
        String listed = airport.getTerminals() == null ? "" : airport.getTerminals();
        boolean known = java.util.Arrays.stream(listed.split(",")).map(String::trim).anyMatch(value::equals);
        if (!known) {
            throw ApiException.badRequest("TERMINAL_NOT_FOUND", "Unknown terminal for this airport");
        }
        return value;
    }

    /** Only fr, en and ar have mail texts; anything else (including a missing header) means French. */
    private static String language(Locale locale) {
        String lang = locale.getLanguage();
        return lang.equals("en") || lang.equals("ar") ? lang : "fr";
    }

    private static String normalizeFlight(String flight) {
        String value = blankToNull(flight);
        return value == null ? null : value.replace(" ", "").toUpperCase(Locale.ROOT);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
