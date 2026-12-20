package com.airporttransfer.booking;

import com.airporttransfer.booking.BookingDtos.AirportSummary;
import com.airporttransfer.booking.BookingDtos.BookingDto;
import com.airporttransfer.booking.BookingDtos.DriverSummary;
import com.airporttransfer.booking.BookingDtos.VehicleTypeSummary;
import com.airporttransfer.booking.BookingDtos.ZoneSummary;
import com.airporttransfer.catalog.Airport;
import com.airporttransfer.catalog.VehicleType;
import com.airporttransfer.catalog.Zone;
import com.airporttransfer.user.UserRepository;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.springframework.beans.factory.annotation.Autowired;

@Mapper(componentModel = "spring")
public abstract class BookingMapper {

    @Autowired
    protected BookingStatusService statuses;

    @Autowired
    protected CancellationPolicy cancellation;

    @Autowired
    protected UserRepository users;

    @Mapping(target = "priceDemo", source = "priceDemo")
    @Mapping(target = "cancellable",
        expression = "java(statuses.canTransition(booking.getStatus(), BookingStatus.CANCELLED))")
    @Mapping(target = "editable", expression = "java(statuses.isCustomerEditable(booking.getStatus()))")
    @Mapping(target = "freeCancellationUntil", expression = "java(cancellation.freeUntil(booking))")
    @Mapping(target = "cancellableByCustomer",
        expression = "java(statuses.canTransition(booking.getStatus(), BookingStatus.CANCELLED)"
            + " && cancellation.isFree(booking, java.time.Instant.now()))")
    @Mapping(target = "driver", expression = "java(driverOf(booking))")
    public abstract BookingDto toDto(Booking booking);

    /** The driver's name and phone, shown to the customer only once a driver is assigned and until the trip ends. */
    DriverSummary driverOf(Booking booking) {
        boolean visible = booking.getStatus() == BookingStatus.ASSIGNED || booking.getStatus() == BookingStatus.IN_PROGRESS;
        if (!visible || booking.getAssignedDriverId() == null) {
            return null;
        }
        return users.findById(booking.getAssignedDriverId())
            .map(driver -> new DriverSummary(driver.getFullName(), driver.getPhone()))
            .orElse(null);
    }

    abstract AirportSummary toSummary(Airport airport);

    abstract ZoneSummary toSummary(Zone zone);

    abstract VehicleTypeSummary toSummary(VehicleType vehicleType);
}
