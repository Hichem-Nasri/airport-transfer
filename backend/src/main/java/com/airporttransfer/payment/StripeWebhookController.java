package com.airporttransfer.payment;

import com.airporttransfer.booking.CardCheckoutService;
import com.airporttransfer.common.ApiException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Receives Stripe's events. The signature is verified against the raw body before anything is read; the browser is
 * never trusted for payment status. Answers 200 for events it deliberately ignores so Stripe stops retrying them.
 */
@RestController
@RequestMapping("/api/public/stripe")
@ConditionalOnExpression("!'${app.stripe.secret-key:}'.isBlank()")
public class StripeWebhookController {

    private static final Logger log = LoggerFactory.getLogger(StripeWebhookController.class);
    private static final Duration TOLERANCE = Duration.ofMinutes(5);

    private final CardCheckoutService checkout;
    private final ObjectMapper json;
    private final String webhookSecret;

    public StripeWebhookController(CardCheckoutService checkout, ObjectMapper json,
                                   @Value("${app.stripe.webhook-secret:}") String webhookSecret) {
        this.checkout = checkout;
        this.json = json;
        this.webhookSecret = webhookSecret;
    }

    @PostMapping("/webhook")
    public ResponseEntity<Void> receive(@RequestBody String payload,
                                        @RequestHeader(value = "Stripe-Signature", required = false) String signature)
        throws Exception {
        if (!StripeSignature.isValid(payload, signature, webhookSecret, Instant.now(), TOLERANCE)) {
            return ResponseEntity.badRequest().build();
        }
        JsonNode event = json.readTree(payload);
        String type = event.path("type").asText();
        JsonNode session = event.path("data").path("object");
        boolean succeeded = type.equals("checkout.session.completed") || type.equals("checkout.session.async_payment_succeeded");
        if (succeeded && "paid".equals(session.path("payment_status").asText())) {
            try {
                checkout.onPaid(session.path("metadata").path("bookingId").asLong(),
                    session.path("payment_intent").asText(null), session.path("amount_total").asLong(),
                    session.path("currency").asText());
            } catch (ApiException e) {
                log.error("Stripe event {} for booking {} not applied: {}", event.path("id").asText(),
                    session.path("metadata").path("bookingId").asText(), e.getMessage());
            }
        }
        return ResponseEntity.ok().build();
    }
}
