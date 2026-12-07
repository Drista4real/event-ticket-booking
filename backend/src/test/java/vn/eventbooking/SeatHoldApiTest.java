package vn.eventbooking;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

import com.jayway.jsonpath.JsonPath;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.ECDSASigner;
import com.nimbusds.jose.jwk.Curve;
import com.nimbusds.jose.jwk.ECKey;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.gen.ECKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.context.jdbc.SqlMergeMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@AutoConfigureMockMvc
class SeatHoldApiTest extends SeatHoldIntegrationTest {
    private static final UUID ALICE = UUID.randomUUID();
    private static final UUID BOB = UUID.randomUUID();
    private static final String ISSUER = "https://issuer.example.test/auth/v1";
    private static final String BODY = "{\"seatId\":\"" + SEAT + "\"}";
    private static ECKey key;
    private static HttpServer keys;

    @Autowired MockMvc mvc;

    @DynamicPropertySource
    static void signingKeys(DynamicPropertyRegistry properties) throws Exception {
        key = new ECKeyGenerator(Curve.P_256).keyID("test-key").generate();
        keys = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        byte[] jwks = new JWKSet(key.toPublicJWK()).toString().getBytes(StandardCharsets.UTF_8);
        keys.createContext("/keys", exchange -> {
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, jwks.length);
            try (var output = exchange.getResponseBody()) {
                output.write(jwks);
            }
        });
        keys.start();
        properties.add("spring.security.oauth2.resourceserver.jwt.issuer-uri", () -> ISSUER);
        properties.add("spring.security.oauth2.resourceserver.jwt.jwk-set-uri",
                () -> "http://127.0.0.1:" + keys.getAddress().getPort() + "/keys");
    }

    @AfterAll
    static void stopKeys() {
        if (keys != null) keys.stop(0);
    }

    private String token(UUID customer) throws Exception {
        return token(customer.toString(), ISSUER, "authenticated", Instant.now().plusSeconds(300), key);
    }

    private String token(String subject, String issuer, String audience, Instant expires, ECKey signingKey) throws Exception {
        var claims = new JWTClaimsSet.Builder().subject(subject).issuer(issuer).audience(audience)
                .expirationTime(Date.from(expires)).build();
        var jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.ES256).keyID(key.getKeyID()).build(), claims);
        jwt.sign(new ECDSASigner(signingKey));
        return "Bearer " + jwt.serialize();
    }

    private ResultActions hold(UUID session, String body, String bearer) throws Exception {
        return mvc.perform(post("/api/v1/sessions/{session}/holds", session)
                .header("Authorization", bearer).contentType("application/json").content(body));
    }

    private ResultActions booking(UUID id, UUID customer) throws Exception {
        return mvc.perform(get("/api/v1/bookings/{id}", id).header("Authorization", token(customer)));
    }

    @Test
    void onlyWinnerCanReadTheirBookingEvenAfterExpiry() throws Exception {
        String receipt = hold(SESSION, BODY, token(ALICE)).andExpect(status().isCreated())
                .andExpect(jsonPath("$.sessionId").value(SESSION.toString()))
                .andExpect(jsonPath("$.seatId").value(SEAT.toString()))
                .andExpect(jsonPath("$.seatNumber").value("A01"))
                .andExpect(jsonPath("$.status").value("PENDING_PAYMENT"))
                .andExpect(jsonPath("$.expiresAt").value(DEADLINE.toString()))
                .andReturn().getResponse().getContentAsString();
        UUID id = UUID.fromString(JsonPath.read(receipt, "$.bookingId"));
        hold(SESSION, BODY, token(BOB)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SEAT_HELD")).andExpect(jsonPath("$.bookingId").doesNotExist());
        booking(id, ALICE).andExpect(status().isOk()).andExpect(content().json(receipt));
        String hidden = booking(UUID.randomUUID(), BOB).andExpect(status().isNotFound())
                .andReturn().getResponse().getContentAsString();
        booking(id, BOB).andExpect(status().isNotFound()).andExpect(content().string(hidden));
        when(clock.instant()).thenReturn(DEADLINE);
        booking(id, ALICE).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("EXPIRED"))
                .andExpect(jsonPath("$.expiresAt").value(DEADLINE.toString()));
    }

    @Test
    @SqlMergeMode(SqlMergeMode.MergeMode.MERGE)
    @Sql("/fixtures/sold-early-seat.sql")
    void confirmedLegacyBookingRemainsReadableWithNoPaymentHistory() throws Exception {
        var id = UUID.fromString("10000000-0000-0000-0000-000000000001");
        booking(id, PaymentTestFixture.LINH).andExpect(status().isOk())
                .andExpect(jsonPath("$.bookingId").value(id.toString()))
                .andExpect(jsonPath("$.seatNumber").value("A01"))
                .andExpect(jsonPath("$.status").value("CONFIRMED"));
        booking(id, PaymentTestFixture.MINH).andExpect(status().isNotFound());
    }

    @Test
    void rejectsInvalidRequestsBeforeWriting() throws Exception {
        for (String body : new String[]{"{}", "[]", "{\"seatId\":null}", "{\"seatId\":\"oops\"}",
                "{\"seatIds\":[]}", "{\"seatId\":[\"" + SEAT + "\"]}",
                "{\"seatId\":\"" + SEAT + "\",\"customerId\":\"" + BOB + "\"}"}) {
            hold(SESSION, body, token(ALICE)).andExpect(status().isBadRequest());
        }
        mvc.perform(get("/api/v1/bookings/oops").header("Authorization", token(ALICE))).andExpect(status().isBadRequest());
        assertThat(owner()).isNull();
    }

    @Test
    void reportsMissingInventoryAndClosedOrSoldSeats() throws Exception {
        String alice = token(ALICE);
        hold(UUID.randomUUID(), BODY, alice).andExpect(status().isNotFound());
        hold(SESSION, "{\"seatId\":\"" + UUID.randomUUID() + "\"}", alice).andExpect(status().isNotFound());
        jdbc.update("UPDATE booking_app.event_sessions SET sale_status='CLOSED' WHERE id=?", SESSION);
        hold(SESSION, BODY, alice).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SESSION_CLOSED"));
        jdbc.update("UPDATE booking_app.event_sessions SET sale_status='OPEN' WHERE id=?", SESSION);
        holds.hold(BOB, SESSION, SEAT);
        jdbc.update("UPDATE booking_app.session_seats SET status='SOLD' WHERE session_id=? AND seat_id=?", SESSION, SEAT);
        hold(SESSION, BODY, alice).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SEAT_SOLD"));
    }

    @Test
    void requiresVerifiedCustomerAccessTokens() throws Exception {
        mvc.perform(post("/api/v1/sessions/{session}/holds", SESSION).contentType("application/json").content(BODY))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/bookings/{id}", UUID.randomUUID())).andExpect(status().isUnauthorized());
        String subject = ALICE.toString();
        Instant future = Instant.now().plusSeconds(300);
        for (String invalid : new String[]{"Bearer invalid", token("bad-sub", ISSUER, "authenticated", future, key),
                token(subject, ISSUER, "wrong", future, key), token(subject, "https://other.example", "authenticated", future, key),
                token(subject, ISSUER, "authenticated", Instant.now().minusSeconds(300), key),
                token(subject, ISSUER, "authenticated", future, new ECKeyGenerator(Curve.P_256).generate())}) {
            hold(SESSION, BODY, invalid).andExpect(status().isUnauthorized());
        }
        assertThat(owner()).isNull();
    }
}
