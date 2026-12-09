package vn.eventbooking;

import java.time.Instant;
import java.util.List;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasItems;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class OrganizerPublishTest extends OrganizerPublishFixture {
    @Autowired DataSource source;

    @Test
    void missingEventDetailsAndSlotsAreReportedTogether() throws Exception {
        publish("mai").andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.errors[*].field", hasItems("description", "location", "slots")));
        assertDraftIsPrivate();
    }

    @Test
    void oneInvalidSlotKeepsAllSlotsClosedUntilFixed() throws Exception {
        completeDetails();
        String first = slot(EARLY, "20", "150000");
        String second = slot(LATE, "12", null);

        publish("mai").andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.errors.length()").value(1))
                .andExpect(jsonPath("$.errors[0].slotId").value(second))
                .andExpect(jsonPath("$.errors[0].field").value("priceVnd"));
        assertDraftIsPrivate();
        mvc.perform(get(publicSeatPath(first))).andExpect(status().isNotFound());
        mvc.perform(get(publicSeatPath(second))).andExpect(status().isNotFound());

        mvc.perform(patch(draftPath() + "/slots/" + second).header("Authorization", bearer("mai"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"priceVnd\":\"180000\"}"))
                .andExpect(status().isOk());
        publish("mai").andExpect(status().isOk()).andExpect(jsonPath("$.id").value(event))
                .andExpect(jsonPath("$.state").value("PUBLISHED"));
        catalog().andExpect(status().isOk()).andExpect(jsonPath("$.sessions.length()").value(2));
    }

    @Test
    void rejectsAStartAtTheClockBoundaryAndNonpositiveCapacityOrPrice() throws Exception {
        completeDetails();
        slot(START.toString(), "0", "0");
        slot(null, "-1", "-100");
        String missing = slot(LATE, "null", "180000");
        publish("mai").andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.errors.length()").value(7))
                .andExpect(jsonPath("$.errors[?(@.slotId == '" + missing + "')].field", contains("seatCount")))
                .andExpect(jsonPath("$.errors[*].field", hasItems("startsAt", "seatCount", "priceVnd")));
        assertDraftIsPrivate();
    }

    @Test
    void usersCannotPublishAnotherOrganizersDraft() throws Exception {
        completeDetails();
        slot(EARLY, "20", "150000");
        mvc.perform(post(draftPath() + "/publish")).andExpect(status().isUnauthorized());
        publish("lan").andExpect(status().isForbidden());
        publish("an").andExpect(status().isNotFound());
        assertDraftIsPrivate();
    }

    @Test
    void concurrentAndRepeatedPublishCreatesOneEventWithExactInventory() throws Exception {
        completeDetails();
        String first = slot(EARLY, "20", "150000");
        String second = slot(LATE, "12", "180000");
        var barrier = new CyclicBarrier(2);
        try (var workers = Executors.newFixedThreadPool(2)) {
            var calls = List.of(workers.submit(() -> publishTogether(barrier)),
                    workers.submit(() -> publishTogether(barrier)));
            for (var call : calls) call.get(15, TimeUnit.SECONDS).andExpect(status().isOk())
                    .andExpect(jsonPath("$.id").value(event)).andExpect(jsonPath("$.state").value("PUBLISHED"));
        }
        when(clock.instant()).thenReturn(Instant.parse(LATE).plusSeconds(1));
        publish("mai").andExpect(status().isOk()).andExpect(jsonPath("$.id").value(event));

        assertThat(countEvent()).isOne();
        assertThat(countSessions()).isEqualTo(2);
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM booking_app.seats WHERE venue_id=?::uuid
                """, Integer.class, event)).isEqualTo(20);
        assertThat(jdbc.queryForList("""
                SELECT count(*) FROM booking_app.session_seats WHERE session_id IN (?::uuid, ?::uuid)
                GROUP BY session_id ORDER BY count(*)
                """, Integer.class, first, second)).containsExactly(12, 20);
    }

    @Test
    void inventoryInsertErrorRollsBackTheWholePublish() throws Exception {
        completeDetails();
        slot(EARLY, "20", "150000");
        String second = slot(LATE, "12", "180000");
        jdbc.execute("ALTER TABLE booking_app.session_seats ADD CONSTRAINT organizer_test_reject_slot "
                + "CHECK (session_id <> '" + second + "'::uuid)");
        try {
            assertThatThrownBy(() -> publish("mai")).hasRootCauseInstanceOf(org.postgresql.util.PSQLException.class)
                    .hasCauseInstanceOf(DataIntegrityViolationException.class);
            assertDraftIsPrivate();
            assertThat(jdbc.queryForObject("""
                    SELECT count(*) FROM booking_app.seats WHERE venue_id=?::uuid
                    """, Integer.class, event)).isZero();
        } finally {
            jdbc.execute("ALTER TABLE booking_app.session_seats DROP CONSTRAINT organizer_test_reject_slot");
        }
        publish("mai").andExpect(status().isOk());
        assertThat(countSessions()).isEqualTo(2);
    }

    @Test
    void waitingSlotEditChecksPublishedStateAfterTheEventRowIsUnlocked() throws Exception {
        completeDetails();
        String first = slot(EARLY, "20", "150000");

        try (var worker = Executors.newSingleThreadExecutor()) {
            java.util.concurrent.Future<ResultActions> edit;
            try (var publishing = source.getConnection();
                 var eventWrite = publishing.prepareStatement("""
                         UPDATE booking_app.organizer_events SET state='PUBLISHED' WHERE id=?::uuid
                         RETURNING pg_backend_pid()
                         """)) {
                publishing.setAutoCommit(false);
                eventWrite.setString(1, event);
                try (var blocker = eventWrite.executeQuery()) {
                    assertThat(blocker.next()).isTrue();
                    int pid = blocker.getInt(1);
                    edit = worker.submit(() -> mvc.perform(patch(draftPath() + "/slots/" + first)
                            .header("Authorization", bearer("mai"))
                            .contentType(MediaType.APPLICATION_JSON).content("{\"seatCount\":99}")));
                    long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(8);
                    while (!Boolean.TRUE.equals(jdbc.queryForObject("""
                            SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE ? = ANY(pg_blocking_pids(pid)))
                            """, Boolean.class, pid))) {
                        if (edit.isDone() || System.nanoTime() >= deadline) {
                            throw new AssertionError("The slot update did not wait for the publishing lock");
                        }
                        Thread.sleep(20);
                    }
                }
                publishing.commit();
            }
            edit.get(8, TimeUnit.SECONDS).andExpect(status().isConflict());
        }
        read(draftPath(), "mai").andExpect(jsonPath("$.slots[0].seatCount").value(20));
    }

    private void assertDraftIsPrivate() throws Exception {
        assertThat(countEvent()).isZero();
        assertThat(countSessions()).isZero();
        read(draftPath(), "mai").andExpect(jsonPath("$.state").value("DRAFT"));
        catalog().andExpect(status().isNotFound());
    }

    private ResultActions publishTogether(CyclicBarrier barrier) throws Exception {
        barrier.await(8, TimeUnit.SECONDS);
        return publish("mai");
    }

    private int countEvent() {
        return jdbc.queryForObject("SELECT count(*) FROM booking_app.events WHERE id=?::uuid", Integer.class, event);
    }

    private int countSessions() {
        return jdbc.queryForObject("SELECT count(*) FROM booking_app.event_sessions WHERE event_id=?::uuid",
                Integer.class, event);
    }
}
