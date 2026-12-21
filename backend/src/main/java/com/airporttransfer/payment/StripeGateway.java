package com.airporttransfer.payment;

import com.airporttransfer.booking.Booking;
import com.airporttransfer.booking.PaymentMethod;
import com.airporttransfer.common.ApiException;
import com.fasterxml.jackson.databind.JsonNode;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * Card payments through Stripe Checkout (EUR and USD). The customer types the card on Stripe's own page, so no card
 * data ever reaches this server. Only enabled when {@code STRIPE_SECRET_KEY} is set. Amounts are the booking's price
 * snapshot converted to minor units (cents), never recomputed.
 */
@Component
@ConditionalOnExpression("!'${app.stripe.secret-key:}'.isBlank()")
public class StripeGateway implements OnlineGateway {

    private static final Logger log = LoggerFactory.getLogger(StripeGateway.class);
    private static final Set<String> CURRENCIES = Set.of("EUR", "USD");

    private final RestClient client;

    @Autowired
    public StripeGateway(@Value("${app.stripe.secret-key}") String secretKey,
                         @Value("${app.stripe.api-base:https://api.stripe.com}") String apiBase) {
        this(RestClient.builder().baseUrl(apiBase), secretKey);
    }

    StripeGateway(RestClient.Builder builder, String secretKey) {
        this.client = builder.defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + secretKey).build();
    }

    @Override
    public PaymentMethod method() {
        return PaymentMethod.CARD;
    }

    @Override
    public String provider() {
        return "STRIPE";
    }

    @Override
    public boolean supports(String currency) {
        return currency != null && CURRENCIES.contains(currency.toUpperCase());
    }

    /** The amount in the smallest currency unit (cents); EUR and USD have two decimals. */
    static long minorUnits(BigDecimal amount) {
        return amount.movePointRight(2).setScale(0, RoundingMode.HALF_UP).longValueExact();
    }

    @Override
    public Checkout createCheckout(Booking booking, String customerEmail, String successUrl, String cancelUrl) {
        if (!supports(booking.getCurrency())) {
            throw ApiException.badRequest("PAYMENT_METHOD_NOT_AVAILABLE", "Card payment is not available in this currency");
        }
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("mode", "payment");
        form.add("client_reference_id", booking.getReference());
        form.add("success_url", successUrl);
        form.add("cancel_url", cancelUrl);
        if (customerEmail != null && !customerEmail.isBlank()) {
            form.add("customer_email", customerEmail);
        }
        form.add("line_items[0][quantity]", "1");
        form.add("line_items[0][price_data][currency]", booking.getCurrency().toLowerCase());
        form.add("line_items[0][price_data][unit_amount]", Long.toString(minorUnits(booking.getAmount())));
        form.add("line_items[0][price_data][product_data][name]", "HMS Shuttle " + booking.getReference());
        form.add("metadata[bookingId]", Long.toString(booking.getId()));
        form.add("metadata[reference]", booking.getReference());
        form.add("payment_intent_data[metadata][bookingId]", Long.toString(booking.getId()));
        JsonNode session = post("/v1/checkout/sessions", form, "checkout-" + booking.getId() + "-" + System.nanoTime());
        return new Checkout(session.path("id").asText(), session.path("url").asText());
    }

    @Override
    public String refund(Payment payment) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("payment_intent", payment.getExternalRef());
        JsonNode refund = post("/v1/refunds", form, "refund-" + payment.getId());
        return refund.path("id").asText(null);
    }

    private JsonNode post(String path, MultiValueMap<String, String> form, String idempotencyKey) {
        try {
            JsonNode body = client.post().uri(path).contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .header("Idempotency-Key", idempotencyKey).body(form).retrieve().body(JsonNode.class);
            if (body == null) {
                throw new ApiException(HttpStatus.BAD_GATEWAY, "PAYMENT_PROVIDER_ERROR", "Empty answer from the payment provider");
            }
            return body;
        } catch (RestClientException e) {
            log.error("Stripe call {} failed: {}", path, e.getMessage());
            throw new ApiException(HttpStatus.BAD_GATEWAY, "PAYMENT_PROVIDER_ERROR", "The payment provider is unavailable");
        }
    }
}
