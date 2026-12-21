package com.airporttransfer.booking;

import com.airporttransfer.booking.CardCheckoutService.CheckoutDto;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Starts the hosted card payment of a booking, for a signed-in customer or for a guest holding the e-mailed token. */
@RestController
public class CheckoutController {

    private final CardCheckoutService service;

    public CheckoutController(CardCheckoutService service) {
        this.service = service;
    }

    @PostMapping("/api/bookings/{id}/checkout")
    public CheckoutDto customer(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        return service.startForCustomer(Long.valueOf(jwt.getSubject()), id);
    }

    @PostMapping("/api/public/trips/{reference}/checkout")
    public CheckoutDto guest(@PathVariable String reference, @RequestParam String token) {
        return service.startForGuest(reference, token);
    }
}
