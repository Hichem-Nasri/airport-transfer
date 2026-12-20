package com.airporttransfer.booking;

import java.nio.charset.StandardCharsets;
import java.security.InvalidKeyException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Access token of a booking made without an account: an HMAC of the booking reference with the server secret.
 * Nothing is stored; whoever holds the link (sent by e-mail) can view and cancel that one booking.
 */
@Component
public class GuestAccessTokens {

    private final byte[] secret;

    public GuestAccessTokens(@Value("${app.jwt.secret}") String secret) {
        this.secret = ("guest-access:" + secret).getBytes(StandardCharsets.UTF_8);
    }

    public String tokenFor(String reference) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(reference.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException | InvalidKeyException e) {
            throw new IllegalStateException("HMAC is not available", e);
        }
    }

    public boolean matches(String reference, String token) {
        return token != null && MessageDigest.isEqual(
            tokenFor(reference).getBytes(StandardCharsets.UTF_8), token.getBytes(StandardCharsets.UTF_8));
    }
}
