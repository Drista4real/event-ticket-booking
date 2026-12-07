package vn.eventbooking;

import java.util.UUID;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import vn.eventbooking.payment.gateway.MockPaymentGateway.Outcome;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class PaymentApiTest extends PaymentHttpTest {
    @Test
    void expiredSummaryDistinguishesUnknownResultFromVerifiedLateCharge() throws Exception {
        String body = open(booking, LINH, "checkout").andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        UUID attempt = UUID.fromString(JsonPath.read(body, "$.attemptId"));
        when(clock.instant()).thenReturn(DEADLINE);
        summary(booking, LINH).andExpect(status().isOk()).andExpect(jsonPath("$.bookingStatus").value("EXPIRED"))
                .andExpect(jsonPath("$.attempts[0].attemptId").value(attempt.toString()))
                .andExpect(jsonPath("$.attempts[0].status").value("PENDING")).andExpect(jsonPath("$.tickets").isEmpty())
                .andExpect(jsonPath("$.canRetry").value(false)).andExpect(jsonPath("$.reviews").isEmpty());
        open(booking, LINH, "new").andExpect(status().isConflict());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.payment_receipts", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.payment_reviews", Integer.class)).isZero();
        callback(gateway.result("late", attempt, booking, BOOKED_PRICE, Outcome.SUCCESS)).andExpect(status().isOk());
        summary(booking, LINH).andExpect(status().isOk()).andExpect(jsonPath("$.bookingStatus").value("EXPIRED"))
                .andExpect(jsonPath("$.attempts[0].status").value("SUCCESS")).andExpect(jsonPath("$.canRetry").value(false))
                .andExpect(jsonPath("$.reviews[0].reference").value("late"))
                .andExpect(jsonPath("$.reviews[0].reason").value("HOLD_EXPIRED"))
                .andExpect(jsonPath("$.reviewReferences[0]").value("late")).andExpect(jsonPath("$.tickets").isEmpty());
        summary(booking, MINH).andExpect(status().isNotFound());
        // Historical reviews from milestone 2 used the general unavailability reason.
        jdbc.update("UPDATE booking_app.payment_reviews SET reason='HOLD_UNAVAILABLE' WHERE reference='late'");
        summary(booking, LINH).andExpect(jsonPath("$.reviews[0].reason").value("HOLD_EXPIRED"));
    }

    @Test
    void ownerOnlyAndStableKey() throws Exception {
        summary(booking, LINH).andExpect(status().isOk()).andExpect(jsonPath("$.attempts").isEmpty());
        open(booking, null, "one").andExpect(status().isUnauthorized());
        open(booking, MINH, "one").andExpect(status().isNotFound());
        open(UUID.randomUUID(), LINH, "one").andExpect(status().isNotFound());
        summary(booking, MINH).andExpect(status().isNotFound());
        open(booking, LINH, null).andExpect(status().isBadRequest());
        String first = open(booking, LINH, "one").andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        open(booking, LINH, "one").andExpect(status().isOk()).andExpect(content().json(first));
        open(booking, LINH, "two").andExpect(status().isConflict());
        when(clock.instant()).thenReturn(DEADLINE);
        open(booking, LINH, "three").andExpect(status().isConflict());
        summary(booking, LINH).andExpect(jsonPath("$.bookingStatus").value("EXPIRED"))
                .andExpect(jsonPath("$.canRetry").value(false)).andExpect(jsonPath("$.tickets").isEmpty());
    }

    @Test
    void simultaneousOpensResumeOneAttempt() throws Exception {
        var start = new CyclicBarrier(2);
        Callable<Integer> checkout = () -> {
            start.await(5, TimeUnit.SECONDS);
            return open(booking, LINH, "same").andReturn().getResponse().getStatus();
        };
        try (var executor = Executors.newFixedThreadPool(2)) {
            var results = executor.invokeAll(List.of(checkout, checkout), 20, TimeUnit.SECONDS);
            assertThat(List.of(results.get(0).get(), results.get(1).get())).containsExactlyInAnyOrder(200, 201);
        }
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.payment_attempts", Integer.class)).isOne();
    }
}
