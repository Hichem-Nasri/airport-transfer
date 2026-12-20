package com.airporttransfer.booking;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.airporttransfer.user.Role;
import com.airporttransfer.user.User;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

@Transactional
class GuestBookingIT extends OperationsTestSupport {

    private ResultActions guestBook(String email, Instant pickupAt) throws Exception {
        ObjectNode body = json.createObjectNode();
        body.put("fullName", "Ali Ben Salah");
        body.put("email", email);
        body.put("phone", "+33 6 12 34 56 78");
        body.set("booking", bookingRequest(pickupAt));
        return mvc.perform(post("/api/public/guest-bookings").contentType(MediaType.APPLICATION_JSON)
            .content(body.toString()));
    }

    @Test
    void visitorBooksWithoutAccountAndManagesTheBookingWithItsToken() throws Exception {
        // Étant donné un visiteur sans compte
        String email = email("guest");

        // Quand il réserve avec son nom, son e-mail et son téléphone
        JsonNode created = read(guestBook(email, Instant.now().plus(3, ChronoUnit.DAYS)).andExpect(status().isCreated()));
        String reference = created.get("bookings").get(0).get("booking").get("reference").asText();
        String token = created.get("bookings").get(0).get("accessToken").asText();

        // Alors le jeton donne accès à cette réservation, et seulement à elle
        mvc.perform(get("/api/public/trips/" + reference).param("token", token))
            .andExpect(status().isOk()).andExpect(jsonPath("$.reference").value(reference));
        mvc.perform(get("/api/public/trips/" + reference).param("token", "0".repeat(64)))
            .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("BOOKING_NOT_FOUND"));

        // Et il permet d'annuler tant que l'annulation gratuite est ouverte
        mvc.perform(post("/api/public/trips/" + reference + "/cancel").param("token", token))
            .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELLED"));
    }

    @Test
    void sameGuestEmailReusesTheGuestAccount() throws Exception {
        // Étant donné un invité qui a déjà réservé
        String email = email("guest");
        guestBook(email, Instant.now().plus(3, ChronoUnit.DAYS)).andExpect(status().isCreated());

        // Quand il réserve à nouveau avec le même e-mail
        // Alors la réservation est acceptée
        guestBook(email, Instant.now().plus(4, ChronoUnit.DAYS)).andExpect(status().isCreated());
    }

    @Test
    void emailOfARealAccountIsRefusedSoNobodyCanAttachBookingsToIt() throws Exception {
        // Étant donné un client inscrit
        User registered = account("registered", Role.CUSTOMER);

        // Quand un visiteur réserve avec son e-mail
        // Alors on lui demande de se connecter
        guestBook(registered.getEmail(), Instant.now().plus(3, ChronoUnit.DAYS))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ACCOUNT_EXISTS"));
    }

    @Test
    void guestAccountCannotSignInWithoutClaimingIt() throws Exception {
        // Étant donné un compte invité
        String email = email("guest");
        guestBook(email, Instant.now().plus(3, ChronoUnit.DAYS)).andExpect(status().isCreated());

        // Quand on tente de se connecter avec un mot de passe quelconque
        // Alors la connexion échoue
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"%s\",\"password\":\"secret-123\"}".formatted(email)))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void routeEstimateIsPublicAndUnknownRoutesAre404() throws Exception {
        // Étant donné la route Tunis vers la zone Z01 sans estimation
        // Quand on la demande
        // Alors la réponse est 404
        mvc.perform(get("/api/public/route-estimate").param("airportId", tun.toString())
                .param("zoneId", z01.toString()))
            .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("ROUTE_ESTIMATE_NOT_FOUND"));
    }
}
