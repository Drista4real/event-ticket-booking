package vn.eventbooking;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import vn.eventbooking.booking.application.SeatExpiryService;
import vn.eventbooking.booking.application.SeatHoldException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

class SeatExpiryTest extends SeatHoldIntegrationTest {
    @Autowired SeatExpiryService expiry;

    @Test
    void readReflectsDeadlineAndReleasesOnlyTheOwnersSeat() {
        UUID customer = UUID.randomUUID();
        var original = holds.hold(customer, SESSION, SEAT);
        when(clock.instant()).thenReturn(DEADLINE.minusNanos(1_000));
        assertThat(holds.findBooking(customer, original.bookingId()).orElseThrow().receipt()).isEqualTo(original);
        expiry.releaseOverdueBatch();
        assertThat(owner()).isEqualTo(original.bookingId());

        when(clock.instant()).thenReturn(DEADLINE);
        assertThat(holds.findBooking(UUID.randomUUID(), original.bookingId())).isEmpty();
        var expired = holds.findBooking(customer, original.bookingId()).orElseThrow().receipt();
        assertThat(expired.status()).isEqualTo("EXPIRED");
        assertThat(expired.expiresAt()).isEqualTo(DEADLINE);
        assertThat(storedStatus(original.bookingId())).isEqualTo("EXPIRED");
        assertThat(owner()).isNull();
        assertThat(jdbc.queryForObject("SELECT status FROM booking_app.session_seats WHERE session_id = ?",
                String.class, SESSION)).isEqualTo("AVAILABLE");
    }

    @Test
    void delayedCleanupReleasesOverdueSeatAndPreservesItsNeighboursNewHold() {
        UUID customer = UUID.randomUUID();
        var first = holds.hold(customer, SESSION, SEAT);
        var other = holds.hold(customer, UUID.fromString("00000000-0000-0000-0000-000000000021"), SEAT);
        when(clock.instant()).thenReturn(DEADLINE);
        var next = holds.hold(UUID.randomUUID(), SESSION, SEAT);
        expiry.releaseOverdueBatch();
        expiry.releaseOverdueBatch();

        assertThat(storedStatus(other.bookingId())).isEqualTo("EXPIRED");
        assertThat(jdbc.queryForObject("SELECT status FROM booking_app.session_seats WHERE session_id = ?",
                String.class, other.sessionId())).isEqualTo("AVAILABLE");
        assertThat(holds.findBooking(customer, first.bookingId()).orElseThrow().receipt().status()).isEqualTo("EXPIRED");
        assertThat(owner()).isEqualTo(next.bookingId());
        assertThat(storedStatus(next.bookingId())).isEqualTo("PENDING_PAYMENT");
    }

    @Test
    void nextCustomerCanHoldExactlyAtDeadlineWithoutWaitingForCleanup() {
        var original = holds.hold(UUID.randomUUID(), SESSION, SEAT);
        when(clock.instant()).thenReturn(DEADLINE.minusSeconds(1));
        assertThatThrownBy(() -> holds.hold(UUID.randomUUID(), SESSION, SEAT))
                .isInstanceOf(SeatHoldException.class).hasMessage("SEAT_HELD");
        assertThat(storedStatus(original.bookingId())).isEqualTo("PENDING_PAYMENT");

        when(clock.instant()).thenReturn(DEADLINE);
        var next = holds.hold(UUID.randomUUID(), SESSION, SEAT);
        assertThat(storedStatus(original.bookingId())).isEqualTo("EXPIRED");
        assertThat(storedStatus(next.bookingId())).isEqualTo("PENDING_PAYMENT");
        assertThat(owner()).isEqualTo(next.bookingId());
        assertThat(next.expiresAt()).isEqualTo(DEADLINE.plusSeconds(600));
    }
}
