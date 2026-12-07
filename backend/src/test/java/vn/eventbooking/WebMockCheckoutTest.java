package vn.eventbooking;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.ResultActions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ActiveProfiles("test")
class WebMockCheckoutTest extends PaymentHttpTest {
    @Test
    void onlyOwnerCanSimulateForTheMatchingAttempt() throws Exception {
        UUID attempt = checkout();
        var other = holds.hold(MINH, LATE_SESSION, SEAT);
        simulate(booking, attempt, null).andExpect(status().isUnauthorized());
        simulate(booking, attempt, MINH).andExpect(status().isNotFound());
        simulate(other.bookingId(), attempt, MINH).andExpect(status().isNotFound());
        simulate(booking, UUID.randomUUID(), LINH).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.payment_receipts", Integer.class)).isZero();
        simulate(booking, attempt, LINH).andExpect(status().isNoContent());
        summary(booking, LINH).andExpect(jsonPath("$.bookingStatus").value("CONFIRMED"))
                .andExpect(jsonPath("$.tickets.length()").value(1));
    }

    @Test
    void concurrentAndRetriedSimulationKeepsOriginalEvidenceAndIssuesOneTicket() throws Exception {
        UUID attempt = checkout();
        var barrier = new CyclicBarrier(2);
        try (var workers = Executors.newFixedThreadPool(2)) {
            var calls = List.of(workers.submit(() -> simulateTogether(attempt, barrier)),
                    workers.submit(() -> simulateTogether(attempt, barrier)));
            for (var call : calls) assertThat(call.get(15, TimeUnit.SECONDS)).isEqualTo(204);
        }

        // Discard the HTTP response and retry at a later time, when the hold would already have expired.
        when(clock.instant()).thenReturn(DEADLINE.plusSeconds(1));
        simulate(booking, attempt, LINH).andExpect(status().isNoContent());
        assertThat(jdbc.queryForList("SELECT reference FROM booking_app.payment_receipts", String.class))
                .containsExactly("web-mock-" + attempt);
        assertThat(jdbc.queryForObject("SELECT gateway_at FROM booking_app.payment_receipts",
                java.sql.Timestamp.class).toInstant()).isEqualTo(START);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.payment_reviews", Integer.class)).isZero();
        summary(booking, LINH).andExpect(jsonPath("$.bookingStatus").value("CONFIRMED"))
                .andExpect(jsonPath("$.attempts[0].status").value("SUCCESS"))
                .andExpect(jsonPath("$.tickets.length()").value(1));
    }

    @Test
    void lateCaptureKeepsMinhsHoldAndProvidesAReviewReference() throws Exception {
        UUID attempt = checkout();
        when(clock.instant()).thenReturn(DEADLINE);
        var minh = holds.hold(MINH, SESSION, SEAT);
        summary(booking, LINH).andExpect(jsonPath("$.bookingStatus").value("EXPIRED"))
                .andExpect(jsonPath("$.attempts[0].status").value("PENDING"))
                .andExpect(jsonPath("$.tickets").isEmpty());

        simulate(booking, attempt, LINH).andExpect(status().isNoContent());
        when(clock.instant()).thenReturn(Instant.parse("2026-12-01T11:12:00Z"));
        simulate(booking, attempt, LINH).andExpect(status().isNoContent());
        summary(booking, LINH).andExpect(jsonPath("$.bookingStatus").value("EXPIRED"))
                .andExpect(jsonPath("$.attempts[0].status").value("SUCCESS"))
                .andExpect(jsonPath("$.reviews.length()").value(1))
                .andExpect(jsonPath("$.reviews[0].reason").value("HOLD_EXPIRED"))
                .andExpect(jsonPath("$.reviews[0].reference").value("web-mock-" + attempt))
                .andExpect(jsonPath("$.tickets").isEmpty());
        assertThat(owner()).isEqualTo(minh.bookingId());
        assertThat(storedStatus(minh.bookingId())).isEqualTo("PENDING_PAYMENT");
    }

    private UUID checkout() throws Exception {
        String body = open(booking, LINH, "checkout").andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return UUID.fromString(JsonPath.read(body, "$.attemptId"));
    }

    private int simulateTogether(UUID attempt, CyclicBarrier barrier) throws Exception {
        barrier.await(5, TimeUnit.SECONDS);
        return simulate(booking, attempt, LINH).andReturn().getResponse().getStatus();
    }

    private ResultActions simulate(UUID order, UUID attempt, UUID customer) throws Exception {
        var request = post("/api/v1/bookings/{order}/payments/{attempt}/simulate", order, attempt);
        if (customer != null) request.header("Authorization", "Bearer " + customer);
        return mvc.perform(request);
    }
}
