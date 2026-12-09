package vn.eventbooking;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.ResultActions;
import vn.eventbooking.payment.gateway.MockPaymentGateway.Outcome;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AdminSalesHistoryTest extends StoppedEventPaymentFixture {
    private static final Instant V7_TIME = NOW.minusSeconds(180);
    private static final String V7_REASON = "Chờ xác nhận địa điểm";
    private static final String FIRST_REASON = "Địa điểm đã sẵn sàng";
    private static final String SECOND_REASON = "Mai đã xác nhận có thể mở cửa";
    private static final String SECOND_STOP = "Tạm dừng để kiểm tra thiết bị";
    private static final String FINAL_REASON = "Thiết bị đã kiểm tra xong";
    private final UUID formerAdmin = UUID.randomUUID();

    @Test
    void twoAdminsAndALostResponsePreserveTheMigratedStopAndOnlyOneReopen() throws Exception {
        seedMigratedStop();
        var start = new CyclicBarrier(2);
        try (var workers = Executors.newFixedThreadPool(2)) {
            var first = workers.submit(() -> reopenAtBarrier(start, "admin", FIRST_REASON));
            var second = workers.submit(() -> reopenAtBarrier(start, "second-admin", SECOND_REASON));
            var firstResponse = first.get(15, TimeUnit.SECONDS);
            var secondResponse = second.get(15, TimeUnit.SECONDS);
            assertThat(List.of(firstResponse.getStatus(), secondResponse.getStatus())).containsExactlyInAnyOrder(201, 200);
            assertThat(secondResponse.getContentAsString()).isEqualTo(firstResponse.getContentAsString());

            boolean firstWon = firstResponse.getStatus() == 201;
            UUID winner = firstWon ? admin : secondAdmin;
            String winningToken = firstWon ? "admin" : "second-admin";
            String winningReason = firstWon ? FIRST_REASON : SECOND_REASON;
            when(clock.instant()).thenReturn(NOW.plusSeconds(1));
            reopen(event, winningToken, 1, winningReason).andExpect(status().isOk())
                    .andExpect(content().json(firstResponse.getContentAsString(), JsonCompareMode.STRICT));

            session("admin-returns", admin);
            ResultActions history = detail("admin-returns")
                    .andExpect(header().string("Cache-Control", containsString("no-store")))
                    .andExpect(jsonPath("$.revision").value(2))
                    .andExpect(jsonPath("$.history.length()").value(2));
            expectDecision(history, 1, "STOP", formerAdmin, V7_TIME, V7_REASON);
            expectDecision(history, 2, "REOPEN", winner, NOW, winningReason);
        }
        assertThat(decisionCount()).isEqualTo(2);
    }

    @Test
    void staleConfirmationCannotChangeTheSecondStopAndFourDecisionsDoNotMultiplyStats() throws Exception {
        holds.hold(LAN, earlySession, seat("A01"));
        var sold = holds.hold(LAN, earlySession, seat("A02"));
        UUID attempt = newAttempt(sold.bookingId(), "lan", "history-sale", sold.expiresAt());
        deliver(result(sold.bookingId(), attempt, "history-sale", NOW, Outcome.SUCCESS));
        seedMigratedStop();
        stop(ansEvent, "admin", "Dừng workshop khác").andExpect(status().isCreated());
        reopen(event, "admin", 1, FIRST_REASON).andExpect(status().isCreated());

        Instant secondStop = NOW.plusSeconds(1);
        when(clock.instant()).thenReturn(secondStop);
        mvc.perform(stopRequest(event, SECOND_STOP).header("Authorization", bearer("second-admin"))
                        .content("""
                                {"reason":"%s","expectedRevision":2}
                                """.formatted(SECOND_STOP)))
                .andExpect(status().isCreated());
        reopen(event, "admin", 1, "Xác nhận cũ").andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SALES_STATE_CHANGED"));
        detail("admin").andExpect(jsonPath("$.saleStatus").value("STOPPED"))
                .andExpect(jsonPath("$.revision").value(3))
                .andExpect(jsonPath("$.history.length()").value(3));
        assertThat(decisionCount()).isEqualTo(3);

        Instant secondReopen = NOW.plusSeconds(2);
        when(clock.instant()).thenReturn(secondReopen);
        reopen(event, "second-admin", 3, FINAL_REASON).andExpect(status().isCreated());
        ResultActions history = detail("second-admin").andExpect(jsonPath("$.revision").value(4))
                .andExpect(jsonPath("$.saleStatus").value("OPEN"))
                .andExpect(jsonPath("$.history.length()").value(4))
                .andExpect(jsonPath("$.sessions[*].sessionId", contains(earlySession.toString(), lateSession.toString())))
                .andExpect(jsonPath("$.sessions[*].available", contains(18, 12)))
                .andExpect(jsonPath("$.sessions[*].held", contains(1, 0)))
                .andExpect(jsonPath("$.sessions[*].sold", contains(1, 0)));
        expectDecision(history, 1, "STOP", formerAdmin, V7_TIME, V7_REASON);
        expectDecision(history, 2, "REOPEN", admin, NOW, FIRST_REASON);
        expectDecision(history, 3, "STOP", secondAdmin, secondStop, SECOND_STOP);
        expectDecision(history, 4, "REOPEN", secondAdmin, secondReopen, FINAL_REASON);
        assertThat(decisionCount()).isEqualTo(4);
    }

    @Test
    void historyIsOnlyInAuthorizedEventDetailsAndEmptyWithoutAnyDecisions() throws Exception {
        seedMigratedStop();
        mvc.perform(get(ADMIN_EVENTS + "/{id}", event)).andExpect(status().isUnauthorized());
        read(ADMIN_EVENTS + "/" + event, "lan").andExpect(status().isForbidden());
        read(ADMIN_EVENTS + "/" + event, "mai").andExpect(status().isForbidden());
        read(ADMIN_EVENTS + "/" + demo, "admin").andExpect(status().isNotFound());
        read(ADMIN_EVENTS + "?q=" + event, "admin").andExpect(status().isOk())
                .andExpect(jsonPath("$[0].history").doesNotExist());
        read(ADMIN_EVENTS + "/" + ansEvent, "admin").andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(0)).andExpect(jsonPath("$.history").isEmpty());
    }

    private void seedMigratedStop() {
        jdbc.update("""
                INSERT INTO booking_app.event_sales_decisions (event_id, revision, kind, admin_subject, decided_at, reason)
                VALUES (?, 1, 'STOP', ?, ?, ?)
                """, UUID.fromString(event), formerAdmin, OffsetDateTime.ofInstant(V7_TIME, ZoneOffset.UTC), V7_REASON);
    }

    private MockHttpServletResponse reopenAtBarrier(CyclicBarrier start, String user, String reason) throws Exception {
        start.await(8, TimeUnit.SECONDS);
        return reopen(event, user, 1, reason).andReturn().getResponse();
    }

    private ResultActions detail(String user) throws Exception {
        return read(ADMIN_EVENTS + "/" + event, user).andExpect(status().isOk());
    }

    private void expectDecision(ResultActions response, int revision, String kind, UUID actor, Instant at, String reason)
            throws Exception {
        String row = "$.history[" + (revision - 1) + "]";
        response.andExpect(jsonPath(row + ".eventId").value(event))
                .andExpect(jsonPath(row + ".revision").value(revision))
                .andExpect(jsonPath(row + ".kind").value(kind))
                .andExpect(jsonPath(row + ".adminSubject").value(actor.toString()))
                .andExpect(jsonPath(row + ".decidedAt").value(at.toString()))
                .andExpect(jsonPath(row + ".reason").value(reason));
    }

    private int decisionCount() {
        return jdbc.queryForObject("SELECT count(*) FROM booking_app.event_sales_decisions WHERE event_id=?",
                Integer.class, UUID.fromString(event));
    }
}
