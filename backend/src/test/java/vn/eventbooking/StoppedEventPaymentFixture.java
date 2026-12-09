package vn.eventbooking;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;

import com.jayway.jsonpath.JsonPath;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import vn.eventbooking.payment.gateway.MockPaymentGateway;
import vn.eventbooking.payment.gateway.MockPaymentGateway.Outcome;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

abstract class StoppedEventPaymentFixture extends AdminEventsFixture {
    static final String BOOKINGS = "/api/v1/bookings";
    static final BigDecimal PRICE = new BigDecimal("150000");

    ResultActions openPayment(UUID booking, String user, String key) throws Exception {
        return mvc.perform(post(BOOKINGS + "/{id}/payments", booking)
                .header("Authorization", bearer(user)).header("Idempotency-Key", key));
    }

    UUID newAttempt(UUID booking, String user, String key, Instant deadline) throws Exception {
        String body = openPayment(booking, user, key).andExpect(status().isCreated())
                .andExpect(jsonPath("$.amount").value(PRICE.doubleValue()))
                .andExpect(jsonPath("$.currency").value("VND"))
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.expiresAt").value(deadline.toString()))
                .andReturn().getResponse().getContentAsString();
        return UUID.fromString(JsonPath.read(body, "$.attemptId"));
    }

    MockPaymentGateway.Delivery result(UUID booking, UUID attempt, String reference, Instant gatewayAt, Outcome outcome) {
        var gateway = new MockPaymentGateway(PaymentHttpTest.SECRET, Clock.fixed(gatewayAt, ZoneOffset.UTC));
        return gateway.result(reference, attempt, booking, PRICE, outcome);
    }

    void deliver(MockPaymentGateway.Delivery result) throws Exception {
        mvc.perform(post("/api/v1/payment-gateway/results").contentType(MediaType.APPLICATION_JSON)
                .header("X-Gateway-Signature", result.signature()).content(result.body())).andExpect(status().isOk());
    }

    ResultActions paymentSummary(UUID booking, String user) throws Exception {
        return read(BOOKINGS + "/" + booking + "/payment-summary", user);
    }

    int ticketCountForSession(UUID session) {
        return jdbc.queryForObject("""
                SELECT count(*) FROM booking_app.tickets t
                JOIN booking_app.session_seats s ON s.id=t.session_seat_id
                WHERE s.session_id=?
                """, Integer.class, session);
    }
}
