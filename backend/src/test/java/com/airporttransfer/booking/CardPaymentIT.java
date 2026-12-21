package com.airporttransfer.booking;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.airporttransfer.payment.PaymentRepository;
import com.airporttransfer.user.Role;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;

@TestPropertySource(properties = {"app.stripe.secret-key=sk_test_dummy", "app.stripe.webhook-secret=whsec_it_secret"})
class CardPaymentIT extends OperationsTestSupport {

    static final String WEBHOOK_SECRET = "whsec_it_secret";

    @Autowired PaymentRepository payments;

    private static String signature(String payload, long timestamp, String secret) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] digest = mac.doFinal((timestamp + "." + payload).getBytes(StandardCharsets.UTF_8));
        return "t=" + timestamp + ",v1=" + HexFormat.of().formatHex(digest);
    }

    private JsonNode bookByCard(String customerToken, String currency) throws Exception {
        ObjectNode request = bookingRequest(Instant.now().plus(3, ChronoUnit.DAYS));
        request.put("currency", currency);
        request.put("paymentMethod", "CARD");
        String res = mvc.perform(post("/api/bookings").header("Authorization", "Bearer " + customerToken)
                .contentType(MediaType.APPLICATION_JSON).content(request.toString()))
            .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return json.readTree(res).get("bookings").get(0);
    }

    private static String event(long bookingId, long amountMinor, String currency) {
        return ("{\"id\":\"evt_1\",\"type\":\"checkout.session.completed\",\"data\":{\"object\":{\"id\":\"cs_1\","
            + "\"payment_status\":\"paid\",\"payment_intent\":\"pi_%d\",\"amount_total\":%d,\"currency\":\"%s\","
            + "\"metadata\":{\"bookingId\":\"%d\"}}}}").formatted(bookingId, amountMinor, currency, bookingId);
    }

    private int webhook(String payload, String signatureHeader) throws Exception {
        var builder = post("/api/public/stripe/webhook").contentType(MediaType.APPLICATION_JSON).content(payload);
        if (signatureHeader != null) {
            builder.header("Stripe-Signature", signatureHeader);
        }
        return mvc.perform(builder).andReturn().getResponse().getStatus();
    }

    @Test
    void aCardBookingIsPaidOnlyByAValidSignedWebhookAndOnlyOnce() throws Exception {
        // Étant donné une réservation par carte en euros
        String customer = token(account("cus", Role.CUSTOMER));
        JsonNode booking = bookByCard(customer, "EUR");
        long id = booking.get("id").asLong();
        long cents = booking.get("amount").decimalValue().movePointRight(2).longValueExact();
        String payload = event(id, cents, "eur");
        long now = Instant.now().getEpochSecond();

        // Quand l'événement arrive sans signature ou mal signé
        assertThat(webhook(payload, null)).isEqualTo(400);
        assertThat(webhook(payload, signature(payload, now, "whsec_wrong"))).isEqualTo(400);

        // Alors la réservation reste à régler
        assertThat(ok("GET", customer, "/api/bookings/" + id, null).get("paymentStatus").asText()).isEqualTo("UNPAID");

        // Quand l'événement signé arrive, puis une seconde fois
        assertThat(webhook(payload, signature(payload, now, WEBHOOK_SECRET))).isEqualTo(200);
        assertThat(webhook(payload, signature(payload, now, WEBHOOK_SECRET))).isEqualTo(200);

        // Alors la réservation est payée, avec un seul paiement et une note d'historique
        assertThat(ok("GET", customer, "/api/bookings/" + id, null).get("paymentStatus").asText()).isEqualTo("PAID");
        var rows = payments.findByBookingIdOrderByIdAsc(id);
        assertThat(rows).hasSize(1);
        assertThat(rows.get(0).getProvider()).isEqualTo("STRIPE");
        assertThat(rows.get(0).getAmount()).isEqualByComparingTo(new BigDecimal(booking.get("amount").asText()));
        String moderator = token(account("mod", Role.MODERATOR));
        call("GET", moderator, "/api/staff/bookings/" + id, null).andExpect(status().isOk())
            .andExpect(jsonPath("$.history[*].note", hasItem(containsString("Card payment received"))));
    }

    @Test
    void aWebhookWithTheWrongAmountDoesNotMarkTheBookingPaid() throws Exception {
        // Étant donné une réservation par carte
        String customer = token(account("cus", Role.CUSTOMER));
        JsonNode booking = bookByCard(customer, "EUR");
        long id = booking.get("id").asLong();
        long cents = booking.get("amount").decimalValue().movePointRight(2).longValueExact();
        String payload = event(id, cents - 1, "eur");

        // Quand Stripe annonce un montant différent du prix
        int status = webhook(payload, signature(payload, Instant.now().getEpochSecond(), WEBHOOK_SECRET));

        // Alors l'événement est acquitté mais la réservation reste à régler
        assertThat(status).isEqualTo(200);
        assertThat(ok("GET", customer, "/api/bookings/" + id, null).get("paymentStatus").asText()).isEqualTo("UNPAID");
        assertThat(payments.findByBookingIdOrderByIdAsc(id)).isEmpty();
    }

    @Test
    void cardIsOfferedOnlyInCurrenciesTheProviderCanCharge() throws Exception {
        String customer = token(account("cus", Role.CUSTOMER));
        ObjectNode request = bookingRequest(Instant.now().plus(3, ChronoUnit.DAYS));
        request.put("currency", "TND");
        request.put("paymentMethod", "CARD");

        mvc.perform(post("/api/bookings").header("Authorization", "Bearer " + customer)
                .contentType(MediaType.APPLICATION_JSON).content(request.toString()))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("PAYMENT_METHOD_NOT_AVAILABLE"));
        mvc.perform(get("/api/public/payment-methods")).andExpect(status().isOk())
            .andExpect(jsonPath("$[0]").value("CASH")).andExpect(jsonPath("$[1]").value("CARD"));
    }

    @Test
    void aCashBookingCannotOpenACardCheckoutAndAStrangerCannotSeeOne() throws Exception {
        String customer = token(account("cus", Role.CUSTOMER));
        String stranger = token(account("oth", Role.CUSTOMER));
        long cash = book(customer, Instant.now().plus(3, ChronoUnit.DAYS));
        long card = bookByCard(customer, "EUR").get("id").asLong();

        call("POST", customer, "/api/bookings/" + cash + "/checkout", null)
            .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("PAYMENT_NOT_BY_CARD"));
        call("POST", stranger, "/api/bookings/" + card + "/checkout", null)
            .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("BOOKING_NOT_FOUND"));
    }
}
