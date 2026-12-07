package vn.eventbooking;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import vn.eventbooking.payment.gateway.MockPaymentGateway.Delivery;
import static vn.eventbooking.payment.gateway.MockPaymentGateway.Outcome.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class PaymentDeliveryTest extends PaymentHttpTest {
    private UUID checkout() throws Exception {
        String body = open(booking, LINH, "pay").andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return UUID.fromString(JsonPath.read(body, "$.attemptId"));
    }

    private void simultaneous(Delivery first, Delivery second) throws Exception {
        var start = new CyclicBarrier(2);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var a = pool.submit(() -> deliverTogether(first, start));
            var b = pool.submit(() -> deliverTogether(second, start));
            assertThat(a.get(15, TimeUnit.SECONDS)).isEqualTo(200);
            assertThat(b.get(15, TimeUnit.SECONDS)).isEqualTo(200);
        }
    }

    private int deliverTogether(Delivery event, CyclicBarrier start) throws Exception {
        start.await(5, TimeUnit.SECONDS);
        return callback(event).andReturn().getResponse().getStatus();
    }

    @Test
    void distinctConcurrentChargesApplyOnceAndExtraIsSearchable() throws Exception {
        UUID attempt = checkout();
        var first = gateway.result("charge-a", attempt, booking, BOOKED_PRICE, SUCCESS);
        var second = gateway.result("charge-b", attempt, booking, BOOKED_PRICE, SUCCESS);
        simultaneous(first, second);
        when(clock.instant()).thenReturn(DEADLINE);
        callback(first).andExpect(status().isOk());
        callback(second).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.payment_receipts", Integer.class)).isEqualTo(2);
        String extra = jdbc.queryForObject("SELECT reference FROM booking_app.payment_receipts WHERE applied_booking_id IS NULL", String.class);
        assertThat(jdbc.queryForObject("""
                SELECT booking_id FROM booking_app.payment_reconciliation
                WHERE reference=? AND reason='EXTRA_PAYMENT' AND amount=? AND currency='VND'
                """, UUID.class, extra, BOOKED_PRICE)).isEqualTo(booking);
        summary(booking, LINH).andExpect(jsonPath("$.tickets.length()").value(1))
                .andExpect(jsonPath("$.reviewReferences[0]").value(extra));
        summary(booking, MINH).andExpect(status().isNotFound());
        assertThat(owner()).isEqualTo(booking);
    }

    @Test
    void duplicateAndConflictingDeliveriesPreserveTheFirstResult() throws Exception {
        UUID attempt = checkout();
        var paid = gateway.result("charge", attempt, booking, BOOKED_PRICE, SUCCESS);
        simultaneous(paid, paid);
        when(clock.instant()).thenReturn(DEADLINE);
        var conflict = gateway.result("charge", attempt, booking, BOOKED_PRICE, FAILED);
        callback(conflict).andExpect(status().isOk());
        callback(conflict).andExpect(status().isOk());
        callback(paid).andExpect(status().isOk());
        var failure = gateway.result("failure", attempt, booking, BOOKED_PRICE, FAILED);
        callback(failure).andExpect(status().isOk());
        callback(failure).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.payment_receipts WHERE outcome='SUCCESS'", Integer.class)).isOne();
        assertThat(jdbc.queryForObject("SELECT reason FROM booking_app.payment_reviews", String.class)).isEqualTo("CONFLICTING_RESULT");
        summary(booking, LINH).andExpect(jsonPath("$.attempts[0].status").value("SUCCESS"))
                .andExpect(jsonPath("$.tickets.length()").value(1)).andExpect(jsonPath("$.reviews").isEmpty());
        assertThat(owner()).isEqualTo(booking);
    }

    @Test
    void onlyAuthenticatedMismatchesReachOperators() throws Exception {
        UUID attempt = checkout();
        var event = gateway.result("currency", attempt, booking, BOOKED_PRICE, SUCCESS);
        String usd = event.body().replace("VND", "USD");
        callback(new Delivery(usd, event.signature())).andExpect(status().isUnauthorized());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.payment_receipts", Integer.class)).isZero();
        Mac signer = Mac.getInstance("HmacSHA256");
        signer.init(new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        callback(new Delivery(usd, HexFormat.of().formatHex(signer.doFinal(usd.getBytes(StandardCharsets.UTF_8)))))
                .andExpect(status().isOk());
        callback(gateway.result("price", attempt, booking, BigDecimal.ONE, SUCCESS)).andExpect(status().isOk());
        callback(gateway.result("order", attempt, UUID.randomUUID(), BOOKED_PRICE, SUCCESS)).andExpect(status().isOk());
        callback(gateway.result("unknown", UUID.randomUUID(), booking, BOOKED_PRICE, SUCCESS)).andExpect(status().isOk());
        assertThat(jdbc.queryForList("SELECT reason FROM booking_app.payment_reviews", String.class))
                .containsExactlyInAnyOrder("RESULT_MISMATCH", "RESULT_MISMATCH", "RESULT_MISMATCH", "UNKNOWN_ATTEMPT");
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM booking_app.payment_reconciliation WHERE reference='unknown'
                    AND booking_id IS NULL AND evidence->>'bookingId'=?
                """, Integer.class, booking.toString())).isOne();
        summary(booking, LINH).andExpect(jsonPath("$.attempts[0].status").value("PENDING"))
                .andExpect(jsonPath("$.tickets").isEmpty()).andExpect(jsonPath("$.reviews").isEmpty());
        assertThat(owner()).isEqualTo(booking);
    }
}
