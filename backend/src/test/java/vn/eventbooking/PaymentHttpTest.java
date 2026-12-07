package vn.eventbooking;

import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import vn.eventbooking.payment.gateway.MockPaymentGateway;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

@AutoConfigureMockMvc
abstract class PaymentHttpTest extends PaymentTestFixture {
    static final String SECRET = UUID.randomUUID().toString();
    @DynamicPropertySource
    static void gatewayConfig(DynamicPropertyRegistry properties) {
        properties.add("booking.mock-gateway.secret", () -> SECRET);
    }

    @Autowired MockMvc mvc;
    @MockitoBean JwtDecoder decoder;
    final MockPaymentGateway gateway = new MockPaymentGateway(SECRET, gatewayClock());
    UUID booking;

    @BeforeEach
    void heldSeat() {
        for (UUID user : new UUID[]{LINH, MINH}) {
            String token = user.toString();
            when(decoder.decode(token)).thenReturn(Jwt.withTokenValue(token).header("alg", "ES256")
                    .subject(token).expiresAt(DEADLINE).build());
        }
        booking = holds.hold(LINH, SESSION, SEAT).bookingId();
    }

    ResultActions open(UUID id, UUID user, String key) throws Exception {
        var request = post("/api/v1/bookings/{id}/payments", id);
        if (user != null) request.header("Authorization", "Bearer " + user);
        if (key != null) request.header("Idempotency-Key", key);
        return mvc.perform(request);
    }

    ResultActions summary(UUID id, UUID user) throws Exception {
        return mvc.perform(get("/api/v1/bookings/{id}/payment-summary", id)
                .header("Authorization", "Bearer " + user));
    }

    ResultActions callback(MockPaymentGateway.Delivery event) throws Exception {
        return mvc.perform(post("/api/v1/payment-gateway/results").contentType("application/json")
                .header("X-Gateway-Signature", event.signature()).content(event.body()));
    }
}
