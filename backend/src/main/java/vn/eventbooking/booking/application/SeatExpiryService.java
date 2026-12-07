package vn.eventbooking.booking.application;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.eventbooking.booking.persistence.BookingWriter;
import vn.eventbooking.inventory.SessionSeat;
import vn.eventbooking.inventory.SessionSeatRepository;

@Service
public class SeatExpiryService {
    private final SessionSeatRepository inventory;
    private final BookingWriter bookings;
    private final Clock clock;

    public SeatExpiryService(SessionSeatRepository inventory, BookingWriter bookings, Clock clock) {
        this.inventory = inventory;
        this.bookings = bookings;
        this.clock = clock;
    }

    // The caller holds the session-seat row lock until both updates commit.
    public boolean expireIfDue(SessionSeat seat, UUID expectedOwner, Instant now) {
        if ("HELD".equals(seat.status()) && expectedOwner.equals(seat.currentBookingId())
                && bookings.expirePending(expectedOwner, now)) {
            seat.release();
            return true;
        }
        return false;
    }

    @Scheduled(cron = "${booking.expiry-cron:*/30 * * * * *}")
    @Transactional
    public void releaseOverdueBatch() {
        Instant cutoff = clock.instant().truncatedTo(ChronoUnit.MICROS);
        for (SessionSeat seat : inventory.lockOverdueBatch(cutoff)) {
            expireIfDue(seat, seat.currentBookingId(), cutoff);
        }
    }
}
