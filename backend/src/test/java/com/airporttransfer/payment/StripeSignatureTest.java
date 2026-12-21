package com.airporttransfer.payment;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class StripeSignatureTest {

    static final String SECRET = "whsec_test_secret";
    static final String PAYLOAD = "{\"id\":\"evt_1\",\"type\":\"checkout.session.completed\"}";
    static final Duration TOLERANCE = Duration.ofMinutes(5);
    static final Instant NOW = Instant.parse("2026-12-21T10:00:00Z");

    @Test
    void aSignatureMadeWithTheSecretIsAccepted() {
        // Étant donné un en-tête signé avec le secret de l'endpoint
        String header = StripeSignature.sign(PAYLOAD, NOW.getEpochSecond(), SECRET);

        // Quand on le vérifie
        boolean valid = StripeSignature.isValid(PAYLOAD, header, SECRET, NOW, TOLERANCE);

        // Alors il est accepté
        assertThat(valid).isTrue();
    }

    @Test
    void aModifiedBodyOrAnotherSecretIsRefused() {
        // Étant donné un en-tête valide pour le corps d'origine
        String header = StripeSignature.sign(PAYLOAD, NOW.getEpochSecond(), SECRET);

        // Quand le corps change ou que le secret est différent
        boolean otherBody = StripeSignature.isValid(PAYLOAD.replace("evt_1", "evt_2"), header, SECRET, NOW, TOLERANCE);
        boolean otherSecret = StripeSignature.isValid(PAYLOAD, header, "whsec_other", NOW, TOLERANCE);

        // Alors la signature est refusée
        assertThat(otherBody).isFalse();
        assertThat(otherSecret).isFalse();
    }

    @Test
    void anOldSignatureIsRefusedToStopReplays() {
        // Étant donné une signature vieille de dix minutes
        String header = StripeSignature.sign(PAYLOAD, NOW.minusSeconds(600).getEpochSecond(), SECRET);

        // Quand on la vérifie avec une tolérance de cinq minutes
        boolean valid = StripeSignature.isValid(PAYLOAD, header, SECRET, NOW, TOLERANCE);

        // Alors elle est refusée
        assertThat(valid).isFalse();
    }

    @Test
    void missingOrMalformedHeadersAreRefused() {
        assertThat(StripeSignature.isValid(PAYLOAD, null, SECRET, NOW, TOLERANCE)).isFalse();
        assertThat(StripeSignature.isValid(PAYLOAD, "", SECRET, NOW, TOLERANCE)).isFalse();
        assertThat(StripeSignature.isValid(PAYLOAD, "t=abc,v1=zz", SECRET, NOW, TOLERANCE)).isFalse();
        assertThat(StripeSignature.isValid(PAYLOAD, "v1=00", SECRET, NOW, TOLERANCE)).isFalse();
        assertThat(StripeSignature.isValid(PAYLOAD, StripeSignature.sign(PAYLOAD, NOW.getEpochSecond(), SECRET), "", NOW, TOLERANCE))
            .isFalse();
    }
}
