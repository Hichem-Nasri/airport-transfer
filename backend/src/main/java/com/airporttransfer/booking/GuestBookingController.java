package com.airporttransfer.booking;

import com.airporttransfer.booking.BookingDtos.BookingDto;
import com.airporttransfer.booking.GuestBookingService.GuestBookingRequest;
import com.airporttransfer.booking.GuestBookingService.GuestBookingsCreatedDto;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Public endpoints (no sign-in) for guest bookings; a booking is reached with the token from its e-mail. */
@RestController
@RequestMapping("/api/public")
public class GuestBookingController {

    private final GuestBookingService service;

    public GuestBookingController(GuestBookingService service) {
        this.service = service;
    }

    @PostMapping("/guest-bookings")
    @ResponseStatus(HttpStatus.CREATED)
    public GuestBookingsCreatedDto create(@Valid @RequestBody GuestBookingRequest request, HttpServletRequest http) {
        return service.create(http.getRemoteAddr(), request);
    }

    @GetMapping("/trips/{reference}")
    public BookingDto view(@PathVariable String reference, @RequestParam String token) {
        return service.view(reference, token);
    }

    @PostMapping("/trips/{reference}/cancel")
    public BookingDto cancel(@PathVariable String reference, @RequestParam String token) {
        return service.cancel(reference, token);
    }
}
