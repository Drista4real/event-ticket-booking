package vn.eventbooking;

import java.util.UUID;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static vn.eventbooking.payment.gateway.MockPaymentGateway.Outcome.FAILED;

class PaymentRetryTest extends PaymentHttpTest {
    @Test
    void retryRequiresVerifiedFailureAndKeepsOriginalDeadline() throws Exception {
        String first = open(booking, LINH, "first").andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        UUID attempt = UUID.fromString(JsonPath.read(first, "$.attemptId"));
        open(booking, LINH, "retry").andExpect(status().isConflict());
        callback(gateway.result("failure", attempt, booking, BOOKED_PRICE, FAILED)).andExpect(status().isOk());
        summary(booking, LINH).andExpect(jsonPath("$.canRetry").value(true)).andExpect(jsonPath("$.tickets").isEmpty());
        open(booking, LINH, "first").andExpect(status().isOk()).andExpect(jsonPath("$.status").value("FAILED"))
                .andExpect(jsonPath("$.attemptId").value(attempt.toString()));
        open(booking, MINH, "retry").andExpect(status().isNotFound());
        when(clock.instant()).thenReturn(DEADLINE.minusSeconds(1));
        String retry = open(booking, LINH, "retry").andExpect(status().isCreated())
                .andExpect(jsonPath("$.expiresAt").value(DEADLINE.toString())).andReturn().getResponse().getContentAsString();
        open(booking, LINH, "retry").andExpect(status().isOk()).andExpect(content().json(retry));
        open(booking, LINH, "another").andExpect(status().isConflict());
        UUID second = UUID.fromString(JsonPath.read(retry, "$.attemptId"));
        callback(gateway.result("retry-failure", second, booking, BOOKED_PRICE, FAILED)).andExpect(status().isOk());
        when(clock.instant()).thenReturn(DEADLINE);
        open(booking, LINH, "another").andExpect(status().isConflict());
        summary(booking, LINH).andExpect(jsonPath("$.bookingStatus").value("EXPIRED"))
                .andExpect(jsonPath("$.canRetry").value(false)).andExpect(jsonPath("$.attempts.length()").value(2));
    }
}
