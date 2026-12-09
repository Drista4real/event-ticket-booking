package vn.eventbooking;

import java.time.Instant;
import java.util.UUID;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static vn.eventbooking.payment.gateway.MockPaymentGateway.Outcome.FAILED;
import static vn.eventbooking.payment.gateway.MockPaymentGateway.Outcome.SUCCESS;

class StoppedEventPaymentTest extends StoppedEventPaymentFixture {
    private static final Instant HELD_AT = Instant.parse("2027-01-20T11:33:00Z");
    private static final Instant STOPPED_AT = Instant.parse("2027-01-20T11:41:00Z");
    private static final Instant EXPIRES_AT = Instant.parse("2027-01-20T11:43:00Z");

    enum Checkout { OPEN_AFTER_STOP, OPEN_BEFORE_STOP, RETRY_AFTER_FAILURE }

    @ParameterizedTest
    @EnumSource(Checkout.class)
    void honorsTheOriginalHoldUntilTheDeadlineAndIssuesOneTicket(Checkout checkout) throws Exception {
        UUID booking = holdLan();
        UUID attempt = checkout == Checkout.OPEN_AFTER_STOP ? null : newAttempt(booking, "lan", "first", EXPIRES_AT);
        stopWorkshop();
        catalog().andExpect(status().isGone());
        read(BOOKINGS + "/" + booking, "lan").andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING_PAYMENT"))
                .andExpect(jsonPath("$.expiresAt").value(EXPIRES_AT.toString()))
                .andExpect(jsonPath("$.bookedPrice").value("150000.00"));

        if (checkout == Checkout.RETRY_AFTER_FAILURE) {
            deliver(result(booking, attempt, "first-failed", STOPPED_AT, FAILED));
            paymentSummary(booking, "lan").andExpect(jsonPath("$.canRetry").value(true))
                    .andExpect(jsonPath("$.attempts[0].status").value("FAILED"))
                    .andExpect(jsonPath("$.tickets").isEmpty());
        }
        Instant verifiedAt = EXPIRES_AT.minusSeconds(1);
        when(clock.instant()).thenReturn(verifiedAt);
        if (attempt == null || checkout == Checkout.RETRY_AFTER_FAILURE) {
            attempt = newAttempt(booking, "lan", "after-stop", EXPIRES_AT);
        }
        var charged = result(booking, attempt, "on-time", verifiedAt, SUCCESS);
        deliver(charged);
        when(clock.instant()).thenReturn(EXPIRES_AT);
        deliver(charged);

        paymentSummary(booking, "lan").andExpect(status().isOk())
                .andExpect(jsonPath("$.bookingStatus").value("CONFIRMED"))
                .andExpect(jsonPath("$.expiresAt").value(EXPIRES_AT.toString()))
                .andExpect(jsonPath("$.attempts.length()").value(checkout == Checkout.RETRY_AFTER_FAILURE ? 2 : 1))
                .andExpect(jsonPath("$.attempts[*].status", hasItem("SUCCESS")))
                .andExpect(jsonPath("$.reviews").isEmpty())
                .andExpect(jsonPath("$.tickets.length()").value(1))
                .andExpect(jsonPath("$.tickets[0].sessionId").value(earlySession.toString()))
                .andExpect(jsonPath("$.tickets[0].seatNumber").value("A01"));
        assertThat(ticketCountForSession(earlySession)).isOne();
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM booking_app.payment_receipts
                WHERE attempt_id=? AND reference='on-time' AND applied_booking_id=? AND currency='VND' AND amount=?
                """, Integer.class, attempt, booking, PRICE)).isOne();
        assertStats(19, 1);
    }

    @ParameterizedTest
    @ValueSource(longs = {0, 12})
    void sendsAnAtOrAfterDeadlineCollectionToReconciliationWithoutIssuingATicket(long delaySeconds) throws Exception {
        UUID booking = holdLan();
        UUID attempt = newAttempt(booking, "lan", "pending", EXPIRES_AT);
        stopWorkshop();

        if (delaySeconds > 0) {
            checkPendingAtDeadline(booking, attempt);
        } else {
            assertThat(storedStatus(booking)).isEqualTo("PENDING_PAYMENT");
        }
        when(clock.instant()).thenReturn(EXPIRES_AT);
        assertStats(20, 0);

        var charged = result(booking, attempt, "late-collection", EXPIRES_AT.minusSeconds(2), SUCCESS);
        when(clock.instant()).thenReturn(EXPIRES_AT.plusSeconds(delaySeconds));
        deliver(charged);
        deliver(charged);
        paymentSummary(booking, "lan").andExpect(status().isOk())
                .andExpect(jsonPath("$.bookingStatus").value("EXPIRED"))
                .andExpect(jsonPath("$.attempts.length()").value(1))
                .andExpect(jsonPath("$.attempts[0].attemptId").value(attempt.toString()))
                .andExpect(jsonPath("$.attempts[0].status").value("SUCCESS"))
                .andExpect(jsonPath("$.canRetry").value(false))
                .andExpect(jsonPath("$.tickets").isEmpty())
                .andExpect(jsonPath("$.reviews.length()").value(1))
                .andExpect(jsonPath("$.reviews[0].reference").value("late-collection"))
                .andExpect(jsonPath("$.reviews[0].reason").value("HOLD_EXPIRED"));
        assertThat(ticketCountForSession(earlySession)).isZero();
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM booking_app.payment_receipts p JOIN booking_app.payment_reviews r USING (reference)
                WHERE p.attempt_id=? AND p.amount=? AND p.currency='VND' AND p.outcome='SUCCESS'
                  AND p.applied_booking_id IS NULL AND r.reason='HOLD_EXPIRED'
                """, Integer.class, attempt, PRICE)).isOne();
        assertStats(20, 0);
        requestHold(earlySession, seat("A01"), "minh").andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EVENT_SALES_STOPPED"));
        assertThat(bookingCount(earlySession)).isOne();
        read(BOOKINGS + "/" + booking, "lan").andExpect(status().isOk())
                .andExpect(jsonPath("$.eventSalesStopped").value(true));
    }

    @Test
    void lanFindsTheSamePreviouslyIssuedTicketAfterSigningInAgain() throws Exception {
        UUID booking = holdLan();
        UUID attempt = newAttempt(booking, "lan", "old-ticket", EXPIRES_AT);
        deliver(result(booking, attempt, "before-stop", HELD_AT, SUCCESS));
        String body = paymentSummary(booking, "lan").andExpect(jsonPath("$.tickets.length()").value(1))
                .andReturn().getResponse().getContentAsString();
        String ticketId = JsonPath.read(body, "$.tickets[0].ticketId");
        read(BOOKINGS + "/" + booking, "lan").andExpect(jsonPath("$.eventSalesStopped").value(false));

        stopWorkshop();
        catalog().andExpect(status().isGone());
        session("lan-returns", LAN);
        read(BOOKINGS, "lan-returns").andExpect(status().isOk())
                .andExpect(jsonPath("$[0].bookingId").value(booking.toString()))
                .andExpect(jsonPath("$[0].eventName").value(WORKSHOP))
                .andExpect(jsonPath("$[0].status").value("CONFIRMED"))
                .andExpect(jsonPath("$[0].ticketCount").value(1));
        read(BOOKINGS + "/" + booking, "lan-returns").andExpect(status().isOk())
                .andExpect(jsonPath("$.eventSalesStopped").value(true))
                .andExpect(jsonPath("$.eventName").value(WORKSHOP))
                .andExpect(jsonPath("$.startsAt").value(EARLY))
                .andExpect(jsonPath("$.seatNumber").value("A01"))
                .andExpect(jsonPath("$.bookedPrice").value("150000.00"));
        paymentSummary(booking, "lan-returns").andExpect(status().isOk())
                .andExpect(jsonPath("$.tickets.length()").value(1))
                .andExpect(jsonPath("$.tickets[0].ticketId").value(ticketId));
        read(BOOKINGS, "minh").andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());
        read(BOOKINGS + "/" + booking, "minh").andExpect(status().isNotFound());
        paymentSummary(booking, "minh").andExpect(status().isNotFound());
        assertThat(ticketCountForSession(earlySession)).isOne();
    }

    private UUID holdLan() {
        when(clock.instant()).thenReturn(HELD_AT);
        var held = holds.hold(LAN, earlySession, seat("A01"));
        assertThat(held.expiresAt()).isEqualTo(EXPIRES_AT);
        return held.bookingId();
    }

    private void stopWorkshop() throws Exception {
        when(clock.instant()).thenReturn(STOPPED_AT);
        stop(event, "admin", "Workshop trùng").andExpect(status().isCreated());
    }

    private void checkPendingAtDeadline(UUID booking, UUID attempt) throws Exception {
        when(clock.instant()).thenReturn(EXPIRES_AT);
        paymentSummary(booking, "lan").andExpect(status().isOk())
                .andExpect(jsonPath("$.bookingStatus").value("EXPIRED"))
                .andExpect(jsonPath("$.expiresAt").value(EXPIRES_AT.toString()))
                .andExpect(jsonPath("$.canRetry").value(false))
                .andExpect(jsonPath("$.attempts[0].attemptId").value(attempt.toString()))
                .andExpect(jsonPath("$.attempts[0].status").value("PENDING"))
                .andExpect(jsonPath("$.tickets").isEmpty())
                .andExpect(jsonPath("$.reviews").isEmpty());
        openPayment(booking, "lan", "too-late").andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("HOLD_UNAVAILABLE"));
    }

    private void assertStats(int available, int sold) throws Exception {
        read(ADMIN_EVENTS + "/" + event, "admin").andExpect(status().isOk())
                .andExpect(jsonPath("$.sessions[0].saleStatus").value("CLOSED"))
                .andExpect(jsonPath("$.sessions[0].available").value(available))
                .andExpect(jsonPath("$.sessions[0].held").value(0))
                .andExpect(jsonPath("$.sessions[0].sold").value(sold))
                .andExpect(jsonPath("$.sessions[1].available").value(12))
                .andExpect(jsonPath("$.sessions[1].held").value(0))
                .andExpect(jsonPath("$.sessions[1].sold").value(0));
    }
}
