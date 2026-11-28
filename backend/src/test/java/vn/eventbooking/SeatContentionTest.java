package vn.eventbooking;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import vn.eventbooking.booking.application.SeatHoldException;
import vn.eventbooking.booking.application.SeatHoldReceipt;

import static java.util.concurrent.TimeUnit.SECONDS;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

class SeatContentionTest extends SeatHoldIntegrationTest {
    private record Attempt(UUID customer, SeatHoldReceipt receipt) {}

    @ParameterizedTest(name = "{0} customers, previously held = {1}")
    @CsvSource({"2,false", "100,false", "100,true"})
    void exactlyOneCustomerOwnsTheSeatAfterAllRequestsFinish(int customers, boolean previouslyHeld) throws Exception {
        if (previouslyHeld) {
            holds.hold(UUID.randomUUID(), SESSION, SEAT);
            when(clock.instant()).thenReturn(DEADLINE);
        }
        var ready = new CountDownLatch(customers);
        var start = new CountDownLatch(1);
        var winners = new ArrayList<Attempt>();
        try (var workers = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Future<Attempt>> results = new ArrayList<>();
            for (int i = 0; i < customers; i++) {
                results.add(workers.submit(() -> {
                    UUID customer = UUID.randomUUID();
                    ready.countDown();
                    if (!start.await(15, SECONDS)) {
                        throw new IllegalStateException("Start gate timed out");
                    }
                    try {
                        return new Attempt(customer, holds.hold(customer, SESSION, SEAT));
                    } catch (SeatHoldException rejection) {
                        assertThat(rejection.reason()).isEqualTo(SeatHoldException.Reason.SEAT_HELD);
                        return new Attempt(customer, null);
                    }
                }));
            }
            assertThat(ready.await(15, SECONDS)).isTrue();
            start.countDown();
            for (var result : results) {
                var attempt = result.get(30, SECONDS);
                if (attempt.receipt() != null) {
                    winners.add(attempt);
                }
            }
        }
        assertThat(winners).hasSize(1);
        var winner = winners.getFirst();
        assertThat(owner()).isEqualTo(winner.receipt().bookingId());
        assertThat(jdbc.queryForList("SELECT customer_id FROM booking_app.bookings WHERE status = 'PENDING_PAYMENT'",
                UUID.class)).containsExactly(winner.customer());
        int total = previouslyHeld ? 2 : 1;
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.bookings", Integer.class)).isEqualTo(total);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.booking_items", Integer.class)).isEqualTo(total);
        assertThat(jdbc.queryForObject("SELECT status FROM booking_app.session_seats WHERE current_booking_id = ?",
                String.class, owner())).isEqualTo("HELD");
    }
}
