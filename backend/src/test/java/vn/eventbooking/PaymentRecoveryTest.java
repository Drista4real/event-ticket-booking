package vn.eventbooking;

import java.util.UUID;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import vn.eventbooking.payment.gateway.MockPaymentGateway.Delivery;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static vn.eventbooking.payment.gateway.MockPaymentGateway.Outcome.SUCCESS;

class PaymentRecoveryTest extends PaymentHttpTest {
    private Delivery charge() throws Exception {
        String body = open(booking, LINH, "recovery").andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        UUID attempt = UUID.fromString(JsonPath.read(body, "$.attemptId"));
        return gateway.result("recovery", attempt, booking, BOOKED_PRICE, SUCCESS);
    }

    private void verifyState(boolean committed) throws Exception {
        int count = committed ? 1 : 0;
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.payment_receipts", Integer.class)).isEqualTo(count);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.payment_reviews", Integer.class)).isZero();
        assertThat(owner()).isEqualTo(booking);
        assertThat(jdbc.queryForObject("SELECT status FROM booking_app.session_seats WHERE current_booking_id=?",
                String.class, booking)).isEqualTo(committed ? "SOLD" : "HELD");
        summary(booking, LINH).andExpect(status().isOk())
                .andExpect(jsonPath("$.bookingStatus").value(committed ? "CONFIRMED" : "PENDING_PAYMENT"))
                .andExpect(jsonPath("$.attempts[0].status").value(committed ? "SUCCESS" : "PENDING"))
                .andExpect(jsonPath("$.tickets.length()").value(count));
    }

    @Test
    void deferredDatabaseFailureRollsBackWholePaymentAndRedeliverySucceeds() throws Exception {
        var event = charge();
        jdbc.execute("""
                CREATE FUNCTION booking_app.fail_test_commit() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN RAISE EXCEPTION 'test payment commit failure'; END; $$
                """);
        try {
            jdbc.execute("""
                    CREATE CONSTRAINT TRIGGER fail_commit AFTER INSERT ON booking_app.tickets
                    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION booking_app.fail_test_commit()
                    """);
            assertThatThrownBy(() -> callback(event)).hasRootCauseInstanceOf(java.sql.SQLException.class)
                    .hasStackTraceContaining("test payment commit failure");
            verifyState(false);
        } finally {
            jdbc.execute("DROP FUNCTION booking_app.fail_test_commit() CASCADE");
        }
        callback(event).andExpect(status().isOk());
        verifyState(true);
    }

    @Test
    void gatewayRedeliversWhenAcknowledgmentIsLostAfterCommit() throws Exception {
        var event = charge();
        callback(event); // Receiver commits, but the sender discards the response.
        verifyState(true);
        callback(event).andExpect(status().isOk());
        verifyState(true);
    }
}
