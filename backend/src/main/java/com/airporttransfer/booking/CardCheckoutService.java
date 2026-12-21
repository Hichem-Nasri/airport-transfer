package com.airporttransfer.booking;

import com.airporttransfer.common.ApiException;
import com.airporttransfer.payment.OnlineGateway.Checkout;
import com.airporttransfer.payment.Payment;
import com.airporttransfer.payment.PaymentService;
import com.airporttransfer.user.Role;
import com.airporttransfer.user.UserService;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Card payment of a booking: opens the hosted payment page, then applies the provider's confirmation. A booking is
 * marked paid only from {@link #onPaid}, which the signed webhook calls; coming back from the payment page proves
 * nothing.
 */
@Service
public class CardCheckoutService {

    /** The address of a hosted payment page. */
    public record CheckoutDto(String url) {
    }

    private final BookingRepository bookings;
    private final PaymentService payments;
    private final BookingWorkflowService workflow;
    private final UserService users;
    private final GuestAccessTokens tokens;
    private final String publicUrl;

    public CardCheckoutService(BookingRepository bookings, PaymentService payments, BookingWorkflowService workflow,
                               UserService users, GuestAccessTokens tokens, @Value("${app.public-url}") String publicUrl) {
        this.bookings = bookings;
        this.payments = payments;
        this.workflow = workflow;
        this.users = users;
        this.tokens = tokens;
        this.publicUrl = publicUrl.endsWith("/") ? publicUrl.substring(0, publicUrl.length() - 1) : publicUrl;
    }

    /** The signed-in customer pays one of their own bookings (someone else's id answers 404). */
    public CheckoutDto startForCustomer(Long customerId, Long bookingId) {
        Booking booking = bookings.findByIdAndCustomerId(bookingId, customerId)
            .orElseThrow(() -> ApiException.notFound("BOOKING_NOT_FOUND", "Booking not found"));
        String page = publicUrl + "/bookings/" + booking.getId();
        return open(booking, page + "?paid=1", page);
    }

    /** A guest pays with the access token from their e-mail; a wrong token looks like a missing booking. */
    public CheckoutDto startForGuest(String reference, String token) {
        Booking booking = bookings.findByReference(reference)
            .filter(b -> tokens.matches(b.getReference(), token))
            .orElseThrow(() -> ApiException.notFound("BOOKING_NOT_FOUND", "Booking not found"));
        String page = publicUrl + "/trip?ref=" + encode(reference) + "&token=" + encode(token);
        return open(booking, page + "&paid=1", page);
    }

    /**
     * Applies a payment confirmed by the provider. A repeated event is harmless. If the booking was cancelled while the
     * customer was paying, the money is given back at once.
     */
    @Transactional
    public void onPaid(Long bookingId, String providerRef, long amountMinor, String currency) {
        Booking booking = bookings.findById(bookingId)
            .orElseThrow(() -> ApiException.notFound("BOOKING_NOT_FOUND", "Booking not found"));
        Optional<Payment> recorded = payments.recordCardPayment(booking, providerRef, amountMinor, currency);
        if (recorded.isEmpty()) {
            return;
        }
        Payment payment = recorded.get();
        Actor actor = new Actor(booking.getCustomerId(), Role.CUSTOMER);
        workflow.recordEdited(booking, actor,
            "Card payment received: " + payment.getAmount().toPlainString() + " " + payment.getCurrency());
        if (booking.getStatus() == BookingStatus.CANCELLED) {
            payments.refundIfPaid(booking);
            workflow.recordEdited(booking, actor, "Booking was cancelled before the payment arrived: refunded");
        }
    }

    private CheckoutDto open(Booking booking, String successUrl, String cancelUrl) {
        String email = users.getActive(booking.getCustomerId()).getEmail();
        Checkout checkout = payments.startCheckout(booking, email, successUrl, cancelUrl);
        return new CheckoutDto(checkout.url());
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }
}
