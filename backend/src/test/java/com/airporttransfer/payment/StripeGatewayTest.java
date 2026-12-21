package com.airporttransfer.payment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.airporttransfer.booking.Booking;
import com.airporttransfer.common.ApiException;
import java.math.BigDecimal;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class StripeGatewayTest {

    MockRestServiceServer server;
    StripeGateway gateway;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://stripe.test");
        server = MockRestServiceServer.bindTo(builder).build();
        gateway = new StripeGateway(builder, "sk_test_123");
    }

    private Booking booking(String amount, String currency) {
        Booking b = mock(Booking.class);
        when(b.getId()).thenReturn(42L);
        when(b.getReference()).thenReturn("HMS-ABC123");
        when(b.getAmount()).thenReturn(new BigDecimal(amount));
        when(b.getCurrency()).thenReturn(currency);
        return b;
    }

    @Test
    void theCheckoutChargesTheExactSnapshotAmountInCents() {
        // Étant donné une réservation de 150,00 EUR
        server.expect(requestTo("https://stripe.test/v1/checkout/sessions"))
            .andExpect(method(HttpMethod.POST))
            .andExpect(header("Authorization", "Bearer sk_test_123"))
            .andExpect(content().formDataContains(Map.of(
                "mode", "payment",
                "client_reference_id", "HMS-ABC123",
                "line_items[0][price_data][currency]", "eur",
                "line_items[0][price_data][unit_amount]", "15000",
                "metadata[bookingId]", "42",
                "success_url", "https://hms.test/ok",
                "cancel_url", "https://hms.test/back")))
            .andRespond(withSuccess("{\"id\":\"cs_1\",\"url\":\"https://checkout.stripe.test/cs_1\"}", MediaType.APPLICATION_JSON));

        // Quand on ouvre la page de paiement
        OnlineGateway.Checkout checkout = gateway.createCheckout(booking("150.00", "EUR"), "a@b.fr",
            "https://hms.test/ok", "https://hms.test/back");

        // Alors Stripe reçoit 15000 centimes et on récupère l'adresse de paiement
        assertThat(checkout.id()).isEqualTo("cs_1");
        assertThat(checkout.url()).isEqualTo("https://checkout.stripe.test/cs_1");
        server.verify();
    }

    @Test
    void aProviderFailureBecomesABadGatewayError() {
        // Étant donné un Stripe en panne
        server.expect(requestTo("https://stripe.test/v1/checkout/sessions")).andRespond(withServerError());

        // Quand on ouvre la page de paiement
        // Alors l'erreur métier est PAYMENT_PROVIDER_ERROR
        assertThatThrownBy(() -> gateway.createCheckout(booking("150.00", "EUR"), null, "https://x/ok", "https://x/ko"))
            .isInstanceOf(ApiException.class)
            .extracting(e -> ((ApiException) e).getCode()).isEqualTo("PAYMENT_PROVIDER_ERROR");
    }

    @Test
    void aRefundTargetsThePaymentIntentOfTheOriginalPayment() {
        // Étant donné un paiement enregistré avec son payment intent
        Payment payment = new Payment(42L, "STRIPE", new BigDecimal("150.00"), "EUR", "pi_999", null);
        server.expect(requestTo("https://stripe.test/v1/refunds"))
            .andExpect(content().formDataContains(Map.of("payment_intent", "pi_999")))
            .andRespond(withSuccess("{\"id\":\"re_1\"}", MediaType.APPLICATION_JSON));

        // Quand on le rembourse
        String ref = gateway.refund(payment);

        // Alors on obtient la référence du remboursement
        assertThat(ref).isEqualTo("re_1");
    }

    @Test
    void onlyEuroAndDollarCanBeCharged() {
        assertThat(gateway.supports("EUR")).isTrue();
        assertThat(gateway.supports("usd")).isTrue();
        assertThat(gateway.supports("TND")).isFalse();
        assertThat(StripeGateway.minorUnits(new BigDecimal("14.71"))).isEqualTo(1471L);
        assertThat(StripeGateway.minorUnits(new BigDecimal("150"))).isEqualTo(15000L);
    }
}
