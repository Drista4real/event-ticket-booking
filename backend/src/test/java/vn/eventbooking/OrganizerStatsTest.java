package vn.eventbooking;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.ResultActions;
import vn.eventbooking.payment.gateway.MockPaymentGateway;
import vn.eventbooking.payment.gateway.MockPaymentGateway.Outcome;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.aMapWithSize;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ActiveProfiles(value = "test", inheritProfiles = false)
@TestPropertySource(properties = "booking.expiry-cron=-")
class OrganizerStatsTest extends OrganizerPublishFixture {
    private static final UUID MINH = UUID.fromString("31000000-0000-0000-0000-000000000004");
    private static final String BOOKINGS = "/api/v1/bookings/";

    @Test
    void countsCurrentHoldsAndSalesPerSessionAtTheExactExpiryBoundary() throws Exception {
        completeDetails();
        // Add the later session first to verify chronological order in the response.
        UUID late = UUID.fromString(slot(LATE, "12", "180000"));
        UUID early = UUID.fromString(slot(EARLY, "20", "150000"));
        publish("mai").andExpect(status().isOk());
        session("minh", MINH);
        UUID seat = seat("A01");

        counts(early, late, START, 20, 0, 0);
        var lansHold = holds.hold(LAN, early, seat);
        UUID lansAttempt = open(lansHold.bookingId(), "lan", "lan-first");
        Instant deadline = lansHold.expiresAt();
        counts(early, late, deadline.minusMillis(1), 19, 1, 0);
        counts(early, late, deadline, 20, 0, 0);
        assertThat(storedStatus(lansHold.bookingId())).isEqualTo("PENDING_PAYMENT");

        var minhsHold = holds.hold(MINH, early, seat);
        UUID failed = open(minhsHold.bookingId(), "minh", "minh-first");
        deliver(minhsHold.bookingId(), failed, Outcome.FAILED);
        UUID success = open(minhsHold.bookingId(), "minh", "minh-retry");
        counts(early, late, deadline, 19, 1, 0);
        deliver(minhsHold.bookingId(), success, Outcome.SUCCESS);
        counts(early, late, deadline, 19, 0, 1);

        deliver(lansHold.bookingId(), lansAttempt, Outcome.SUCCESS);
        counts(early, late, deadline, 19, 0, 1);
        read(BOOKINGS + lansHold.bookingId() + "/payment-summary", "lan")
                .andExpect(jsonPath("$.bookingStatus").value("EXPIRED"))
                .andExpect(jsonPath("$.tickets.length()").value(0))
                .andExpect(jsonPath("$.reviews[0].reason").value("HOLD_EXPIRED"));
        read(BOOKINGS + minhsHold.bookingId() + "/payment-summary", "minh")
                .andExpect(jsonPath("$.bookingStatus").value("CONFIRMED"))
                .andExpect(jsonPath("$.attempts.length()").value(2))
                .andExpect(jsonPath("$.tickets.length()").value(1))
                .andExpect(jsonPath("$.tickets[0].seatNumber").value("A01"));
    }

    @Test
    void reopeningKeepsAvailableHeldAndSoldCountsInTheirOriginalSessions() throws Exception {
        completeDetails();
        UUID late = UUID.fromString(slot(LATE, "12", "180000"));
        UUID early = UUID.fromString(slot(EARLY, "20", "150000"));
        publish("mai").andExpect(status().isOk());
        var sold = holds.hold(LAN, early, seat("A02"));
        UUID paid = open(sold.bookingId(), "lan", "before-stop");
        deliver(sold.bookingId(), paid, Outcome.SUCCESS);
        holds.hold(LAN, early, seat("A01"));
        counts(early, late, START, 18, 1, 1);

        UUID admin = UUID.randomUUID();
        jdbc.update("INSERT INTO booking_app.admin_accounts (subject) VALUES (?)", admin);
        session("admin", admin);
        changeSales("stop-sales", 0);
        counts(early, late, START, 18, 1, 1);
        changeSales("reopen-sales", 1);
        counts(early, late, START, 18, 1, 1);
    }

    @Test
    void checksRoleOwnershipAndPublishedStateWithoutExposingPrivateData() throws Exception {
        stats("mai").andExpect(status().isConflict());
        stats("an").andExpect(status().isNotFound());
        completeDetails();
        slot(EARLY, "20", "150000");
        publish("mai").andExpect(status().isOk());
        catalog().andExpect(status().isOk());

        stats("an").andExpect(status().isNotFound());
        stats("lan").andExpect(status().isForbidden());
        mvc.perform(get(draftPath() + "/stats")).andExpect(status().isUnauthorized());
        read(EVENTS + "/" + UUID.randomUUID() + "/stats", "mai").andExpect(status().isNotFound());
        stats("mai").andExpect(status().isOk()).andExpect(jsonPath("$", aMapWithSize(2)))
                .andExpect(jsonPath("$.sessions[0]", aMapWithSize(5)));
    }

    private ResultActions stats(String user) throws Exception {
        return read(draftPath() + "/stats", user);
    }

    private UUID seat(String seatNumber) {
        return jdbc.queryForObject("SELECT id FROM booking_app.seats WHERE venue_id=? AND seat_number=?",
                UUID.class, UUID.fromString(event), seatNumber);
    }

    private void changeSales(String action, long expectedRevision) throws Exception {
        mvc.perform(post("/api/v1/admin/events/{id}/{action}", event, action)
                        .header("Authorization", bearer("admin")).contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"reason":"Cập nhật địa điểm","expectedRevision":%d}
                                """.formatted(expectedRevision)))
                .andExpect(status().isCreated());
    }

    private void counts(UUID early, UUID late, Instant now, int available, int held, int sold) throws Exception {
        when(clock.instant()).thenReturn(now);
        stats("mai").andExpect(status().isOk())
                .andExpect(jsonPath("$.asOf").value(now.toString()))
                .andExpect(jsonPath("$.sessions.length()").value(2))
                .andExpect(jsonPath("$.sessions[0].sessionId").value(early.toString()))
                .andExpect(jsonPath("$.sessions[0].startsAt").value(EARLY))
                .andExpect(jsonPath("$.sessions[0].available").value(available))
                .andExpect(jsonPath("$.sessions[0].held").value(held))
                .andExpect(jsonPath("$.sessions[0].sold").value(sold))
                .andExpect(jsonPath("$.sessions[1].sessionId").value(late.toString()))
                .andExpect(jsonPath("$.sessions[1].startsAt").value(LATE))
                .andExpect(jsonPath("$.sessions[1].available").value(12))
                .andExpect(jsonPath("$.sessions[1].held").value(0))
                .andExpect(jsonPath("$.sessions[1].sold").value(0));
    }

    private UUID open(UUID booking, String user, String key) throws Exception {
        String body = mvc.perform(post(BOOKINGS + booking + "/payments")
                        .header("Authorization", bearer(user)).header("Idempotency-Key", key))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return UUID.fromString(JsonPath.read(body, "$.attemptId"));
    }

    private void deliver(UUID booking, UUID attempt, Outcome outcome) throws Exception {
        var gateway = new MockPaymentGateway(PaymentHttpTest.SECRET, clock);
        var delivery = gateway.result("stats-" + attempt, attempt, booking, new BigDecimal("150000"), outcome);
        mvc.perform(post("/api/v1/payment-gateway/results").contentType(MediaType.APPLICATION_JSON)
                        .header("X-Gateway-Signature", delivery.signature()).content(delivery.body()))
                .andExpect(status().isOk());
    }
}
