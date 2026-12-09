package vn.eventbooking;

import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class StopSalesHoldRaceTest extends StoppedEventPaymentFixture {
    @Autowired TransactionTemplate transactions;

    @Test
    void holdThatOwnsTheEventLockCanStillPayAfterStop() throws Exception {
        var seatId = seat("A01");
        var receipt = new String[1];
        runAfterEventLock(() -> {
            var response = requestHold(earlySession, seatId, "minh").andExpect(status().isCreated())
                    .andExpect(jsonPath("$.expiresAt").value(NOW.plusSeconds(600).toString()))
                    .andReturn().getResponse();
            receipt[0] = JsonPath.read(response.getContentAsString(), "$.bookingId");
            return null;
        }, () -> stop(event, "admin", "Ngừng bán")).andExpect(status().isCreated());

        assertThat(bookingCount(earlySession)).isOne();
        read("/api/v1/bookings/" + receipt[0], "minh").andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING_PAYMENT"))
                .andExpect(jsonPath("$.expiresAt").value(NOW.plusSeconds(600).toString()));
        assertThat(stopCount()).isOne();

        var booking = UUID.fromString(receipt[0]);
        var deadline = NOW.plusSeconds(600);
        when(clock.instant()).thenReturn(deadline.minusSeconds(1));
        var attempt = newAttempt(booking, "minh", "pay-winning-hold", deadline);
        for (int replay = 0; replay < 2; replay++) {
            mvc.perform(post(BOOKINGS + "/{id}/payments/{attempt}/simulate", booking, attempt)
                    .header("Authorization", bearer("minh"))).andExpect(status().isNoContent());
        }
        paymentSummary(booking, "minh").andExpect(status().isOk())
                .andExpect(jsonPath("$.bookingStatus").value("CONFIRMED"))
                .andExpect(jsonPath("$.expiresAt").value(deadline.toString()))
                .andExpect(jsonPath("$.tickets.length()").value(1))
                .andExpect(jsonPath("$.tickets[0].seatNumber").value("A01"));
        assertThat(ticketCountForSession(earlySession)).isOne();
    }

    @Test
    void waitingHoldSeesTheStopCommittedWhileItWaitedForTheEventLock() throws Exception {
        var seatId = seat("A01");
        runAfterEventLock(() -> stop(event, "admin", "Ngừng bán").andExpect(status().isCreated()),
                () -> requestHold(earlySession, seatId, "minh"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("EVENT_SALES_STOPPED"));
        assertThat(bookingCount(earlySession)).isZero();
        assertThat(ticketCountForSession(earlySession)).isZero();
        assertThat(stopCount()).isOne();
    }

    @Test
    void holdThatReadsTheStopFirstCreatesNoOrderWhileReopenWaits() throws Exception {
        stop(event, "admin", "Tạm ngừng để xác nhận địa điểm").andExpect(status().isCreated());
        UUID seatId = seat("A01");

        runAfterEventLock(() -> requestHold(earlySession, seatId, "minh")
                        .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("EVENT_SALES_STOPPED")),
                this::reopenWorkshop).andExpect(status().isCreated());

        assertThat(bookingCount(earlySession)).isZero();
        read(BOOKINGS, "minh").andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());
        catalog().andExpect(status().isOk());
    }

    @Test
    void waitingHoldCreatesOneOrderWhenReopenCommitsFirst() throws Exception {
        stop(event, "admin", "Tạm ngừng để xác nhận địa điểm").andExpect(status().isCreated());
        UUID seatId = seat("A01");

        String receipt = runAfterEventLock(() -> reopenWorkshop().andExpect(status().isCreated()),
                () -> requestHold(earlySession, seatId, "minh"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.seatNumber").value("A01"))
                .andExpect(jsonPath("$.expiresAt").value(NOW.plusSeconds(600).toString()))
                .andReturn().getResponse().getContentAsString();

        String booking = JsonPath.read(receipt, "$.bookingId");
        read(BOOKINGS, "minh").andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].bookingId").value(booking));
        assertThat(bookingCount(earlySession)).isOne();
    }

    @Test
    void waitingHoldRechecksTheTimeWhenTheSessionStartsBeforeTheEventLockIsReleased() throws Exception {
        stop(event, "admin", "Tạm ngừng để xác nhận địa điểm").andExpect(status().isCreated());
        UUID seatId = seat("A01");

        runAfterEventLock(() -> reopenWorkshop().andExpect(status().isCreated()),
                () -> requestHold(earlySession, seatId, "minh"),
                () -> when(clock.instant()).thenReturn(Instant.parse(EARLY)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SESSION_CLOSED"));

        assertThat(bookingCount(earlySession)).isZero();
    }

    private ResultActions reopenWorkshop() throws Exception {
        return reopen(event, "admin", 1, "Địa điểm đã sẵn sàng");
    }

    private ResultActions runAfterEventLock(Callable<?> first, Callable<ResultActions> waiting) throws Exception {
        return runAfterEventLock(first, waiting, () -> {});
    }

    private ResultActions runAfterEventLock(Callable<?> first, Callable<ResultActions> waiting,
                                           Runnable whileWaiting) throws Exception {
        try (var worker = Executors.newSingleThreadExecutor()) {
            Future<ResultActions> blocked = transactions.execute(transaction -> {
                try {
                    first.call();
                    int pid = jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class);
                    var next = worker.submit(waiting);
                    awaitBlockedBy(pid, next);
                    whileWaiting.run();
                    // The first hold can be rejected and still own the lock until rollback.
                    if (transaction.isRollbackOnly()) transaction.setRollbackOnly();
                    return next;
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                    throw new IllegalStateException(interrupted);
                } catch (Exception failure) {
                    throw new IllegalStateException(failure);
                }
            });
            return blocked.get(8, TimeUnit.SECONDS);
        }
    }

    private void awaitBlockedBy(int pid, Future<?> waiting) throws InterruptedException {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(8);
        while (!Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE ? = ANY(pg_blocking_pids(pid)))
                """, Boolean.class, pid))) {
            if (waiting.isDone() || System.nanoTime() >= deadline) {
                throw new AssertionError("The second transaction did not wait for the event row");
            }
            Thread.sleep(20);
        }
    }
}
