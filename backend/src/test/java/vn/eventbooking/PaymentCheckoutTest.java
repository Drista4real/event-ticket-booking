package vn.eventbooking;

import java.util.UUID;
import java.math.BigDecimal;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import vn.eventbooking.booking.application.SeatExpiryService;
import vn.eventbooking.payment.gateway.MockPaymentGateway;
import vn.eventbooking.payment.gateway.MockPaymentGateway.Outcome;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class PaymentCheckoutTest extends PaymentHttpTest {
    @Autowired SeatExpiryService expiry;

    private UUID openAttempt() throws Exception {
        String body = open(booking, LINH, "first").andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return UUID.fromString(JsonPath.read(body, "$.attemptId"));
    }

    @Test
    void signedResultsMustMatchTheAttemptAndHoldMustStillBeValid() throws Exception {
        UUID attempt = openAttempt();
        callback(gateway.result("wrong-order", attempt, UUID.randomUUID(), BOOKED_PRICE, Outcome.SUCCESS))
                .andExpect(status().isOk());
        callback(gateway.result("wrong-price", attempt, booking, BigDecimal.ONE, Outcome.SUCCESS))
                .andExpect(status().isOk());
        summary(booking, LINH).andExpect(jsonPath("$.attempts[0].status").value("PENDING"))
                .andExpect(jsonPath("$.bookingStatus").value("PENDING_PAYMENT")).andExpect(jsonPath("$.tickets").isEmpty());
        when(clock.instant()).thenReturn(DEADLINE);
        callback(gateway.result("too-late", attempt, booking, BOOKED_PRICE, Outcome.SUCCESS))
                .andExpect(status().isOk());
        summary(booking, LINH).andExpect(jsonPath("$.bookingStatus").value("EXPIRED"))
                .andExpect(jsonPath("$.tickets").isEmpty());
    }

    @Test
    void concurrentDeliveryOfOneResultIssuesOneTicket() throws Exception {
        var event = gateway.result("concurrent", openAttempt(), booking, BOOKED_PRICE, Outcome.SUCCESS);
        var start = new CyclicBarrier(2);
        Callable<Integer> deliver = () -> {
            start.await(5, TimeUnit.SECONDS);
            return callback(event).andReturn().getResponse().getStatus();
        };
        try (var executor = Executors.newFixedThreadPool(2)) {
            var results = executor.invokeAll(List.of(deliver, deliver), 20, TimeUnit.SECONDS);
            assertThat(List.of(results.get(0).get(), results.get(1).get())).containsOnly(200);
        }
        summary(booking, LINH).andExpect(jsonPath("$.tickets.length()").value(1));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.payment_receipts", Integer.class)).isOne();
    }

    @ParameterizedTest
    @ValueSource(ints = {240, 599})
    void verifiedResultSellsOnlyTheHeldSessionOnce(int elapsedSeconds) throws Exception {
        jdbc.update("UPDATE booking_app.session_seats SET price=1 WHERE session_id=?", SESSION);
        var body = open(booking, LINH, "first").andExpect(status().isCreated())
                .andExpect(jsonPath("$.amount").value(150000.5)).andExpect(jsonPath("$.currency").value("VND"))
                .andExpect(jsonPath("$.expiresAt").value(DEADLINE.toString())).andReturn().getResponse().getContentAsString();
        UUID attempt = UUID.fromString(JsonPath.read(body, "$.attemptId"));
        var pending = gateway.result("tx", attempt, booking, BOOKED_PRICE, Outcome.PENDING);
        callback(pending).andExpect(status().isOk());
        summary(booking, LINH).andExpect(jsonPath("$.attempts[0].status").value("PENDING"))
                .andExpect(jsonPath("$.tickets").isEmpty());
        var success = gateway.result("tx", attempt, booking, BOOKED_PRICE, Outcome.SUCCESS);
        callback(new MockPaymentGateway.Delivery(success.body() + " ", success.signature()))
                .andExpect(status().isUnauthorized());
        when(clock.instant()).thenReturn(START.plusSeconds(elapsedSeconds));
        callback(success).andExpect(status().isOk());
        when(clock.instant()).thenReturn(DEADLINE);
        expiry.releaseOverdueBatch();
        callback(success).andExpect(status().isOk());
        open(booking, LINH, "first").andExpect(status().isOk()).andExpect(jsonPath("$.status").value("SUCCESS"));
        summary(booking, LINH).andExpect(status().isOk()).andExpect(jsonPath("$.bookingStatus").value("CONFIRMED"))
                .andExpect(jsonPath("$.tickets.length()").value(1)).andExpect(jsonPath("$.tickets[0].seatNumber").value("A01"))
                .andExpect(jsonPath("$.tickets[0].sessionId").value(SESSION.toString()));
        assertThat(owner()).isEqualTo(booking);
        assertThat(jdbc.queryForObject("SELECT status FROM booking_app.session_seats WHERE session_id=?", String.class, SESSION)).isEqualTo("SOLD");
        assertThat(jdbc.queryForObject("SELECT status FROM booking_app.session_seats WHERE session_id=?", String.class, LATE_SESSION)).isEqualTo("AVAILABLE");
        assertThat(jdbc.queryForObject("SELECT applied_booking_id FROM booking_app.payment_receipts", UUID.class)).isEqualTo(booking);
    }
}
