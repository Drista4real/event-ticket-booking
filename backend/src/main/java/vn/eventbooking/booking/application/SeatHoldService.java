package vn.eventbooking.booking.application;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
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

    public SeatHoldService(SessionSeatRepository inventory, BookingWriter bookings, Clock clock,
                           @Value("${booking.hold-duration:PT10M}") Duration holdDuration) {
        this.inventory = inventory;
        this.bookings = bookings;
        this.clock = clock;
        this.holdDuration = holdDuration;
    }

    @Transactional
    public SeatHoldReceipt hold(UUID customerId, UUID sessionId, UUID seatId) {
        String saleStatus = inventory.lockSessionSaleStatus(sessionId)
                .orElseThrow(() -> new SeatHoldException(Reason.SESSION_NOT_FOUND));
        if (!saleStatus.equals("OPEN")) {
            throw new SeatHoldException(Reason.SESSION_CLOSED);
        }

        SessionSeat seat = inventory.findBySessionIdAndSeatId(sessionId, seatId)
                .orElseThrow(() -> new SeatHoldException(Reason.SEAT_NOT_FOUND));
        if ("SOLD".equals(seat.status())) {
            throw new SeatHoldException(Reason.SEAT_SOLD);
        }
        if ("HELD".equals(seat.status())) {
            throw new SeatHoldException(Reason.SEAT_HELD);
        }

        Instant heldAt = clock.instant().truncatedTo(ChronoUnit.MICROS);
        Instant expiresAt = heldAt.plus(holdDuration);
        String seatNumber = inventory.seatNumber(seatId);
        UUID bookingId = bookings.insertPending(customerId, seat.id(), seat.price(), heldAt, expiresAt);
        seat.holdFor(bookingId);
        return new SeatHoldReceipt(bookingId, sessionId, seatId, seatNumber, "PENDING_PAYMENT", expiresAt);
    }
}
