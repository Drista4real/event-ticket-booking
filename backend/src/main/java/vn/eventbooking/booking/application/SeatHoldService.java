package vn.eventbooking.booking.application;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import vn.eventbooking.booking.application.SeatHoldException.Reason;
import vn.eventbooking.booking.persistence.BookingWriter;
import vn.eventbooking.inventory.SessionSeat;
import vn.eventbooking.inventory.SessionSeatRepository;

@Service
public class SeatHoldService {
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
        return inventory.lockSeatForBooking(customerId, bookingId).map(seat -> {
            Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
            expiry.expireIfDue(seat, bookingId, now);
            return bookings.detail(bookingId, now);
        });
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public SeatHoldReceipt hold(UUID customerId, UUID sessionId, UUID seatId) {
        return hold(customerId, sessionId, seatId, null);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public SeatHoldReceipt hold(UUID customerId, UUID sessionId, UUID seatId, BigDecimal expectedPrice) {
        // Read the stop in a separate statement after acquiring the shared event lock.
        if (inventory.lockEventForHold(sessionId).filter(inventory::hasSalesStop).isPresent()) {
            throw new SeatHoldException(Reason.EVENT_SALES_STOPPED);
        }
        var sale = inventory.lockSessionSale(sessionId)
                .orElseThrow(() -> new SeatHoldException(Reason.SESSION_NOT_FOUND));
        if (!sale.getSaleStatus().equals("OPEN") || !sale.getStartsAt().isAfter(clock.instant())) {
            throw new SeatHoldException(Reason.SESSION_CLOSED);
        }

        SessionSeat seat = inventory.findBySessionIdAndSeatId(sessionId, seatId)
                .orElseThrow(() -> new SeatHoldException(Reason.SEAT_NOT_FOUND));
        Instant heldAt = clock.instant().truncatedTo(ChronoUnit.MICROS);
        if (!sale.getStartsAt().isAfter(heldAt)) {
            throw new SeatHoldException(Reason.SESSION_CLOSED);
        }
        if ("SOLD".equals(seat.status())) {
            throw new SeatHoldException(Reason.SEAT_SOLD);
        }
        if ("HELD".equals(seat.status()) && !expiry.expireIfDue(seat, seat.currentBookingId(), heldAt)) {
            throw new SeatHoldException(Reason.SEAT_HELD);
        }
        if (expectedPrice != null && expectedPrice.compareTo(seat.price()) != 0) {
            throw new SeatHoldException(Reason.PRICE_CHANGED);
        }
        Instant expiresAt = heldAt.plus(holdDuration);
        String seatNumber = inventory.seatNumber(seatId);
        UUID bookingId = bookings.insertPending(customerId, seat.id(), seat.price(), heldAt, expiresAt);
        seat.holdFor(bookingId);
        return new SeatHoldReceipt(bookingId, sessionId, seatId, seatNumber, "PENDING_PAYMENT", expiresAt);
    }
}
