package vn.eventbooking.booking.application;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import vn.eventbooking.booking.application.SeatHoldException.Reason;
import vn.eventbooking.booking.persistence.BookingWriter;
import vn.eventbooking.inventory.SessionSeatRepository;

@Service
public class SeatHoldService {
    public static final int MAX_SEATS = 6;
    public record Selection(UUID seatId, BigDecimal expectedPrice) {}

    private final SessionSeatRepository inventory;
    private final BookingWriter bookings;
    private final Clock clock;
    private final Duration holdDuration;
    private final SeatExpiryService expiry;

    public SeatHoldService(SessionSeatRepository inventory, BookingWriter bookings, Clock clock, SeatExpiryService expiry,
                           @Value("${booking.hold-duration:PT10M}") Duration holdDuration) {
        this.inventory = inventory;
        this.bookings = bookings;
        this.clock = clock;
        this.holdDuration = holdDuration;
        this.expiry = expiry;
    }

    public List<BookingListEntry> myBookings(UUID customerId) {
        return bookings.findByCustomer(customerId, clock.instant().truncatedTo(ChronoUnit.MICROS));
    }

    @Transactional
    public Optional<BookingDetail> findBooking(UUID customerId, UUID bookingId) {
        var seats = inventory.lockSeatsForBooking(customerId, bookingId);
        if (seats.isEmpty()) return Optional.empty();
        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        expiry.expireIfDue(seats, bookingId, now);
        return Optional.of(bookings.detail(bookingId, now));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public SeatHoldReceipt hold(UUID customerId, UUID sessionId, UUID seatId) {
        return hold(customerId, sessionId, seatId, null);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public SeatHoldReceipt hold(UUID customerId, UUID sessionId, UUID seatId, BigDecimal expectedPrice) {
        return holdGroup(customerId, sessionId, List.of(new Selection(seatId, expectedPrice)));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public SeatHoldReceipt holdGroup(UUID customerId, UUID sessionId, List<Selection> choices) {
        if (choices.isEmpty() || choices.size() > MAX_SEATS) throw new SeatHoldException(Reason.INVALID_SELECTION);
        var prices = new HashMap<UUID, BigDecimal>();
        for (var choice : choices) {
            if (choice.seatId() == null || prices.containsKey(choice.seatId())) {
                throw new SeatHoldException(Reason.INVALID_SELECTION);
            }
            prices.put(choice.seatId(), choice.expectedPrice());
        }

        // Read the stop in a separate statement after acquiring the shared event lock.
        if (inventory.lockEventForHold(sessionId).filter(inventory::hasSalesStop).isPresent()) {
            throw new SeatHoldException(Reason.EVENT_SALES_STOPPED);
        }
        var sale = inventory.lockSessionSale(sessionId)
                .orElseThrow(() -> new SeatHoldException(Reason.SESSION_NOT_FOUND));
        if (!sale.getSaleStatus().equals("OPEN") || !sale.getStartsAt().isAfter(clock.instant())) {
            throw new SeatHoldException(Reason.SESSION_CLOSED);
        }

        // The session lock prevents a competing hold from changing the set of siblings while we wait.
        var locked = inventory.lockForHold(sessionId, prices.keySet());
        var requested = locked.stream().filter(seat -> prices.containsKey(seat.seatId())).toList();
        if (requested.size() != choices.size()) throw new SeatHoldException(Reason.SEAT_NOT_FOUND);

        Instant heldAt = clock.instant().truncatedTo(ChronoUnit.MICROS);
        if (!sale.getStartsAt().isAfter(heldAt)) throw new SeatHoldException(Reason.SESSION_CLOSED);
        expiry.expireGroups(locked, heldAt);
        for (var seat : requested) {
            if ("SOLD".equals(seat.status())) throw new SeatHoldException(Reason.SEAT_SOLD);
            if ("HELD".equals(seat.status())) throw new SeatHoldException(Reason.SEAT_HELD);
            var price = prices.get(seat.seatId());
            if (price != null && price.compareTo(seat.price()) != 0) throw new SeatHoldException(Reason.PRICE_CHANGED);
        }

        UUID bookingId = bookings.insertPending(customerId, requested, heldAt, heldAt.plus(holdDuration));
        requested.forEach(seat -> seat.holdFor(bookingId));
        return bookings.receipt(bookingId);
    }
}
