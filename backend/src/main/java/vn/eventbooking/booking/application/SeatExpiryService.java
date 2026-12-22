package vn.eventbooking.booking.application;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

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

    // Callers hold every row in the original group. A late callback may see a different owner.
    public void expireIfDue(List<SessionSeat> seats, UUID booking, Instant now) {
        if (seats.stream().noneMatch(seat -> seat.heldBy(booking))) return;
        if (bookings.expirePending(booking, now)) {
            seats.stream().filter(seat -> seat.heldBy(booking)).forEach(SessionSeat::release);
        }
    }

    void expireGroups(List<SessionSeat> seats, Instant now) {
        seats.stream().filter(seat -> "HELD".equals(seat.status()))
                .collect(Collectors.groupingBy(SessionSeat::currentBookingId))
                .forEach((owner, group) -> expireIfDue(group, owner, now));
    }

    @Scheduled(cron = "${booking.expiry-cron:*/30 * * * * *}")
    @Transactional
    public void releaseOverdueBatch() {
        Instant cutoff = clock.instant().truncatedTo(ChronoUnit.MICROS);
        expireGroups(inventory.lockOverdueBatch(cutoff), cutoff);
    }
}
