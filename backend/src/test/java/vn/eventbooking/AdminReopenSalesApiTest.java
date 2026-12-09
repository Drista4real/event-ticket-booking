package vn.eventbooking;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.test.web.servlet.ResultActions;
import vn.eventbooking.payment.gateway.MockPaymentGateway.Outcome;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AdminReopenSalesApiTest extends StoppedEventPaymentFixture {
    private static final String REASON = "Địa điểm đã sẵn sàng";
    private static final String STOPPED_REASON = "Chờ xác nhận địa điểm";
    private static final String VALID_REQUEST = """
            {"reason":"Địa điểm đã sẵn sàng","expectedRevision":1}
            """;

    @Test
    void previewsSessionsAndReopensOnlyTheWorkshopWithTheSelectedCode() throws Exception {
        UUID past = pastSession();
        closeLateSession();
        stop(event, "admin", STOPPED_REASON).andExpect(status().isCreated());
        stop(ansEvent, "admin", STOPPED_REASON).andExpect(status().isCreated());

        detail().andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(jsonPath("$.eventId").value(event))
                .andExpect(jsonPath("$.organizer.displayName").value("Mai"))
                .andExpect(jsonPath("$.revision").value(1))
                .andExpect(jsonPath("$.saleStatus").value("STOPPED"))
                .andExpect(jsonPath("$.sessions[0].sessionId").value(past.toString()))
                .andExpect(jsonPath("$.sessions[0].eligibleIfReopened").value(false))
                .andExpect(jsonPath("$.sessions[1].sessionId").value(earlySession.toString()))
                .andExpect(jsonPath("$.sessions[1].saleStatus").value("CLOSED"))
                .andExpect(jsonPath("$.sessions[1].eligibleIfReopened").value(true))
                .andExpect(jsonPath("$.sessions[2].sessionId").value(lateSession.toString()))
                .andExpect(jsonPath("$.sessions[2].eligibleIfReopened").value(false));

        reopen(event, "second-admin", 1, "  " + REASON + "  ").andExpect(status().isCreated())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(jsonPath("$.eventId").value(event))
                .andExpect(jsonPath("$.revision").value(2))
                .andExpect(jsonPath("$.kind").value("REOPEN"))
                .andExpect(jsonPath("$.adminSubject").value(secondAdmin.toString()))
                .andExpect(jsonPath("$.decidedAt").value(NOW.toString()))
                .andExpect(jsonPath("$.reason").value(REASON));
        detail().andExpect(jsonPath("$.revision").value(2))
                .andExpect(jsonPath("$.stop").value(nullValue()))
                .andExpect(jsonPath("$.sessions[0].saleStatus").value("CLOSED"))
                .andExpect(jsonPath("$.sessions[1].saleStatus").value("OPEN"))
                .andExpect(jsonPath("$.sessions[2].saleStatus").value("CLOSED"));
        read(ADMIN_EVENTS + "/" + ansEvent, "admin")
                .andExpect(jsonPath("$.saleStatus").value("STOPPED"))
                .andExpect(jsonPath("$.revision").value(1));
        assertThat(decisions(event)).containsExactly("STOP", "REOPEN");
        assertThat(decisions(ansEvent)).containsExactly("STOP");
    }

    @Test
    void rejectsUnauthorizedOrOutOfScopeRequestsAndInvalidFields() throws Exception {
        stop(event, "admin", STOPPED_REASON).andExpect(status().isCreated());
        when(decoder.decode("expired")).thenThrow(new BadJwtException("Jwt expired"));
        mvc.perform(reopenRequest(event, VALID_REQUEST)).andExpect(status().isUnauthorized());
        reopen(event, "expired", 1, REASON).andExpect(status().isUnauthorized());
        reopen(event, "mai", 1, REASON).andExpect(status().isForbidden());
        reopen(event, "lan", 1, REASON).andExpect(status().isForbidden());
        for (String id : List.of(draft, internal.toString(), demo.toString(),
                UUID.randomUUID().toString(), "partial-code")) {
            reopen(id, "admin", 1, REASON).andExpect(status().isNotFound());
        }

        for (String invalid : List.of("null", "[]", "{}", "{\"reason\":null,\"expectedRevision\":1}",
                "{\"reason\":\"\\u00a0 \\t\",\"expectedRevision\":1}",
                "{\"reason\":\"x\\u0000y\",\"expectedRevision\":1}")) {
            submit(invalid).andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("reason"));
        }
        for (String revision : List.of("null", "\"1\"", "1.5", "true", "-1", "9223372036854775808")) {
            submit("""
                    {"reason":"Đã sẵn sàng","expectedRevision":%s}
                    """.formatted(revision)).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.field").value("expectedRevision"));
        }
        submit("{\"reason\":\"Đã sẵn sàng\"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("expectedRevision"));
        submit("{\"reason\":\"Đã sẵn sàng\",\"expectedRevision\":1,\"force\":true}")
                .andExpect(status().isBadRequest());
        assertThat(decisions(event)).containsExactly("STOP");
    }

    @Test
    void rejectsAConfirmationAtTheExactStartTimeEvenWhenThePreviewAllowedIt() throws Exception {
        closeLateSession();
        stop(event, "admin", STOPPED_REASON).andExpect(status().isCreated());
        detail().andExpect(jsonPath("$.sessions[0].eligibleIfReopened").value(true));

        when(clock.instant()).thenReturn(Instant.parse(EARLY));
        reopen(event, "admin", 1, REASON).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("NO_ELIGIBLE_SESSION"));
        detail().andExpect(jsonPath("$.sessions[0].eligibleIfReopened").value(false))
                .andExpect(jsonPath("$.revision").value(1));
        catalog().andExpect(status().isGone());
        assertThat(decisions(event)).containsExactly("STOP");
    }

    @Test
    void aFutureSessionThatIsClosedCannotMakeAnEventEligible() throws Exception {
        jdbc.update("UPDATE booking_app.event_sessions SET sale_status='CLOSED' WHERE event_id=?", UUID.fromString(event));
        stop(event, "admin", STOPPED_REASON).andExpect(status().isCreated());
        reopen(event, "admin", 1, REASON).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("NO_ELIGIBLE_SESSION"));
        assertThat(decisions(event)).containsExactly("STOP");
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void aFutureOpenSessionWithNoFreeSeatsStillQualifies(boolean sold) throws Exception {
        closeLateSession();
        UUID seat = seat("A01");
        jdbc.update("DELETE FROM booking_app.session_seats WHERE session_id=? AND seat_id<>?", earlySession, seat);
        var hold = holds.hold(LAN, earlySession, seat);
        if (sold) {
            UUID attempt = newAttempt(hold.bookingId(), "lan", "before-stop", hold.expiresAt());
            deliver(result(hold.bookingId(), attempt, "paid-before-stop", NOW, Outcome.SUCCESS));
        }
        stop(event, "admin", STOPPED_REASON).andExpect(status().isCreated());
        detail().andExpect(jsonPath("$.sessions[0].available").value(0))
                .andExpect(jsonPath("$.sessions[0].eligibleIfReopened").value(true));
        reopen(event, "admin", 1, REASON).andExpect(status().isCreated());
        requestHold(earlySession, seat, "minh").andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value(sold ? "SEAT_SOLD" : "SEAT_HELD"));
        assertThat(bookingCount(earlySession)).isOne();
    }

    @Test
    void retriesOnlyTheSameTransitionAndRejectsConfirmationsFromAnotherCycle() throws Exception {
        reopen(event, "admin", 0, REASON).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SALES_STATE_CHANGED"));
        stop(event, "admin", STOPPED_REASON).andExpect(status().isCreated());
        String firstReopen = reopen(event, "admin", 1, REASON).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        reopen(event, "second-admin", 1, "Lý do đến sau").andExpect(status().isOk())
                .andExpect(content().json(firstReopen));

        stop(event, "admin", STOPPED_REASON).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SALES_STATE_CHANGED"));
        String secondStop = stopAt(2).andExpect(status().isCreated())
                .andExpect(jsonPath("$.stoppedAt").value(NOW.toString()))
                .andReturn().getResponse().getContentAsString();
        stopAt(2).andExpect(status().isOk()).andExpect(content().json(secondStop));
        reopen(event, "second-admin", 1, "Xác nhận cũ").andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SALES_STATE_CHANGED"));
        assertThat(decisions(event)).containsExactly("STOP", "REOPEN", "STOP");

        reopen(event, "second-admin", 3, "Xác nhận mới").andExpect(status().isCreated())
                .andExpect(jsonPath("$.revision").value(4));
        assertThat(decisions(event)).containsExactly("STOP", "REOPEN", "STOP", "REOPEN");
    }

    private ResultActions detail() throws Exception {
        return read(ADMIN_EVENTS + "/" + event, "admin");
    }

    private ResultActions submit(String body) throws Exception {
        return mvc.perform(reopenRequest(event, body).header("Authorization", bearer("admin")));
    }

    private ResultActions stopAt(long revision) throws Exception {
        return mvc.perform(stopRequest(event, STOPPED_REASON).header("Authorization", bearer("admin"))
                .content("""
                        {"reason":"%s","expectedRevision":%d}
                        """.formatted(STOPPED_REASON, revision)));
    }

    private void closeLateSession() {
        jdbc.update("UPDATE booking_app.event_sessions SET sale_status='CLOSED' WHERE id=?", lateSession);
    }

    private List<String> decisions(String id) {
        return jdbc.queryForList("""
                SELECT kind FROM booking_app.event_sales_decisions WHERE event_id=? ORDER BY revision
                """, String.class, UUID.fromString(id));
    }
}
