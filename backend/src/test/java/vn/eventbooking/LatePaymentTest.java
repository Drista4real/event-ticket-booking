package vn.eventbooking;

import java.sql.Connection;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;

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

class LatePaymentTest extends PaymentHttpTest {
    @Autowired SeatExpiryService expiry;
    @Autowired DataSource source;

    private MockPaymentGateway.Delivery charged(UUID order, UUID customer, String reference, Instant chargedAt) throws Exception {
        String body = open(order, customer, "first").andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        UUID attempt = UUID.fromString(JsonPath.read(body, "$.attemptId"));
        var signer = new MockPaymentGateway(SECRET, Clock.fixed(chargedAt, ZoneOffset.UTC));
        return signer.result(reference, attempt, order, BOOKED_PRICE, Outcome.SUCCESS);
    }

    private void assertLateCharge() {
        assertThat(storedStatus(booking)).isEqualTo("EXPIRED");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.tickets WHERE booking_id=?", Integer.class, booking)).isZero();
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM booking_app.payment_reviews r JOIN booking_app.payment_receipts p USING(reference)
                JOIN booking_app.payment_attempts a ON a.id=p.attempt_id
                WHERE p.reference='linh' AND a.booking_id=? AND a.status='SUCCESS' AND r.reason='HOLD_EXPIRED'
                  AND p.applied_booking_id IS NULL AND p.outcome='SUCCESS' AND p.currency='VND' AND p.amount=?
                """, Integer.class, booking, BOOKED_PRICE)).isOne();
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void cleanupAndCallbackAgreeAtInclusiveDeadline(boolean cleanupFirst) throws Exception {
        var event = charged(booking, LINH, "linh", DEADLINE.minusSeconds(2));
        when(clock.instant()).thenReturn(DEADLINE);
        if (cleanupFirst) expiry.releaseOverdueBatch();
        callback(event).andExpect(status().isOk());
        expiry.releaseOverdueBatch();
        callback(event).andExpect(status().isOk());
        assertLateCharge();
        assertThat(owner()).isNull();
        assertThat(jdbc.queryForObject("SELECT status FROM booking_app.session_seats WHERE session_id=? AND seat_id=?",
                String.class, SESSION, SEAT)).isEqualTo("AVAILABLE");
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void lateCallbackPreservesMinhsHoldOrTicket(boolean bought) throws Exception {
        var old = charged(booking, LINH, "linh", DEADLINE.minusSeconds(2));
        when(clock.instant()).thenReturn(DEADLINE.plusSeconds(60));
        var minh = holds.hold(MINH, SESSION, SEAT);
        if (bought) callback(charged(minh.bookingId(), MINH, "minh", DEADLINE.plusSeconds(60))).andExpect(status().isOk());
        String before = summary(minh.bookingId(), MINH).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        callback(old).andExpect(status().isOk());
        assertLateCharge();
        assertThat(owner()).isEqualTo(minh.bookingId());
        summary(minh.bookingId(), MINH).andExpect(content().json(before))
                .andExpect(jsonPath("$.tickets.length()").value(bought ? 1 : 0))
                .andExpect(jsonPath("$.bookingStatus").value(bought ? "CONFIRMED" : "PENDING_PAYMENT"));
    }

    @Test
    void callbackWaitingOnSeatLockIsJudgedAfterItObtainsTheLock() throws Exception {
        var event = charged(booking, LINH, "linh", DEADLINE.minusSeconds(2));
        when(clock.instant()).thenReturn(DEADLINE.minusSeconds(1));
        try (var worker = Executors.newSingleThreadExecutor()) {
            java.util.concurrent.Future<Integer> response;
            try (Connection c = source.getConnection(); var lock = c.prepareStatement("""
                    SELECT pg_backend_pid() FROM booking_app.session_seats WHERE current_booking_id=? FOR UPDATE
                    """)) {
                c.setAutoCommit(false);
                lock.setObject(1, booking);
                try (var rows = lock.executeQuery()) {
                    assertThat(rows.next()).isTrue();
                    int blocker = rows.getInt(1);
                    response = worker.submit(() -> callback(event).andReturn().getResponse().getStatus());
                    long limit = System.nanoTime() + TimeUnit.SECONDS.toNanos(10);
                    while (!jdbc.queryForObject("""
                            SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE ? = ANY(pg_blocking_pids(pid)))
                            """, Boolean.class, blocker)) {
                        if (System.nanoTime() >= limit) throw new AssertionError("Callback never waited for the seat lock");
                        Thread.sleep(10);
                    }
                    when(clock.instant()).thenReturn(DEADLINE);
                }
                c.commit();
            }
            assertThat(response.get(10, TimeUnit.SECONDS)).isEqualTo(200);
        }
        assertLateCharge();
        assertThat(owner()).isNull();
    }
}
