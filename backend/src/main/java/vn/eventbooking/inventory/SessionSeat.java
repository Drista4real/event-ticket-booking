package vn.eventbooking.inventory;

import java.math.BigDecimal;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "session_seats")
public class SessionSeat {
    @Id
    private UUID id;

    @Column(name = "session_id", nullable = false)
    private UUID sessionId;

    @Column(name = "seat_id", nullable = false)
    private UUID seatId;

    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal price;

    @Column(nullable = false, length = 16)
    private String status;

    @Column(name = "current_booking_id")
    private UUID currentBookingId;

    protected SessionSeat() {
    }

    public UUID id() {
        return id;
    }

    public UUID seatId() {
        return seatId;
    }

    public boolean heldBy(UUID booking) {
        return "HELD".equals(status) && booking.equals(currentBookingId);
    }

    public BigDecimal price() {
        return price;
    }

    public String status() {
        return status;
    }

    public UUID currentBookingId() {
        return currentBookingId;
    }

    public void release() {
        currentBookingId = null;
        status = "AVAILABLE";
    }

    public void sellTo(UUID booking) {
        if (!heldBy(booking)) {
            throw new IllegalStateException("Booking no longer holds this seat");
        }
        status = "SOLD";
    }

    public void holdFor(UUID bookingId) {
        currentBookingId = bookingId;
        status = "HELD";
    }
}
