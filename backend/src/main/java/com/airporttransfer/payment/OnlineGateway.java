package com.airporttransfer.payment;

import com.airporttransfer.booking.Booking;

/** A gateway that sends the customer to a hosted payment page; the result comes back through a signed webhook. */
public interface OnlineGateway extends PaymentGateway {

    /** A hosted payment page: the provider's session id and the address to send the browser to. */
    record Checkout(String id, String url) {
    }

    /** Opens a hosted payment page for the booking's exact price snapshot. */
    Checkout createCheckout(Booking booking, String customerEmail, String successUrl, String cancelUrl);
}
