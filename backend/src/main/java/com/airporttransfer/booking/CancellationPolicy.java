package com.airporttransfer.booking;

import java.time.Duration;
import java.time.Instant;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Free-cancellation rule for customers: a booking can be cancelled by its customer until
 * {@code app.booking.free-cancellation-hours} before the pickup. Staff are not bound by it.
 */
@Component
public class CancellationPolicy {

    private final Duration window;

    public CancellationPolicy(@Value("${app.booking.free-cancellation-hours:24}") long hours) {
        this.window = Duration.ofHours(Math.max(0, hours));
    }

    /** Last instant at which the customer can still cancel. */
    public Instant freeUntil(Booking booking) {
        return booking.getPickupAt().minus(window);
    }

    public boolean isFree(Booking booking, Instant now) {
        return !now.isAfter(freeUntil(booking));
    }
}
