package com.airporttransfer.booking;

import com.airporttransfer.booking.BookingDtos.BookingDto;
import com.airporttransfer.booking.BookingDtos.BookingsCreatedDto;
import com.airporttransfer.booking.BookingDtos.CreateBookingRequest;
import com.airporttransfer.common.ApiException;
import com.airporttransfer.common.RateLimiter;
import com.airporttransfer.user.User;
import com.airporttransfer.user.UserService;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Bookings without sign-up: a guest account is created behind the scenes and the booking is reached by token. */
@Service
public class GuestBookingService {

    static final int MAX_PER_IP_PER_HOUR = 20;

    public record GuestBookingRequest(
        @jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max = 120) String fullName,
        @jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Email
        @jakarta.validation.constraints.Size(max = 254) String email,
        @jakarta.validation.constraints.NotBlank
        @jakarta.validation.constraints.Pattern(regexp = "^[0-9+()\\-. ]{6,20}$") String phone,
        @jakarta.validation.Valid @jakarta.validation.constraints.NotNull CreateBookingRequest booking) {
    }

    public record GuestBookingDto(BookingDto booking, String accessToken) {
    }

    public record GuestBookingsCreatedDto(UUID groupId, List<GuestBookingDto> bookings) {
    }

    private final UserService users;
    private final BookingService bookingService;
    private final BookingRepository bookings;
    private final BookingMapper mapper;
    private final GuestAccessTokens tokens;
    private final RateLimiter limiter;

    public GuestBookingService(UserService users, BookingService bookingService, BookingRepository bookings,
                               BookingMapper mapper, GuestAccessTokens tokens, RateLimiter limiter) {
        this.users = users;
        this.bookingService = bookingService;
        this.bookings = bookings;
        this.mapper = mapper;
        this.tokens = tokens;
        this.limiter = limiter;
    }

    @Transactional
    public GuestBookingsCreatedDto create(String clientIp, GuestBookingRequest request) {
        String key = "guest-booking:ip:" + clientIp;
        limiter.assertAllowed(key, MAX_PER_IP_PER_HOUR, Duration.ofHours(1));
        limiter.record(key, Duration.ofHours(1));
        User guest = users.findOrCreateGuest(request.email(), request.fullName(), request.phone());
        BookingsCreatedDto created = bookingService.create(guest.getId(), request.booking());
        List<GuestBookingDto> withTokens = created.bookings().stream()
            .map(b -> new GuestBookingDto(b, tokens.tokenFor(b.reference()))).toList();
        return new GuestBookingsCreatedDto(created.groupId(), withTokens);
    }

    @Transactional(readOnly = true)
    public BookingDto view(String reference, String token) {
        return mapper.toDto(find(reference, token));
    }

    @Transactional
    public BookingDto cancel(String reference, String token) {
        Booking booking = find(reference, token);
        return bookingService.cancel(booking.getCustomerId(), booking.getId());
    }

    private Booking find(String reference, String token) {
        return bookings.findByReference(reference)
            .filter(b -> tokens.matches(b.getReference(), token))
            .orElseThrow(() -> ApiException.notFound("BOOKING_NOT_FOUND", "Booking not found"));
    }
}
