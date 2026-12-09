package vn.eventbooking.inventory;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface SessionSeatRepository extends Repository<SessionSeat, UUID> {
    interface SessionSale {
        String getSaleStatus();
        Instant getStartsAt();
    }

    @Query(value = """
            SELECT e.id FROM booking_app.event_sessions s
            JOIN booking_app.events e ON e.id=s.event_id
            WHERE s.id=:sessionId FOR SHARE OF e
            """, nativeQuery = true)
    Optional<UUID> lockEventForHold(UUID sessionId);

    @Query(value = """
            SELECT EXISTS (SELECT 1 FROM booking_app.current_event_sales_decisions
                           WHERE event_id=:eventId AND kind='STOP')
            """, nativeQuery = true)
    boolean hasSalesStop(UUID eventId);

    @Query(value = """
            SELECT sale_status AS "saleStatus", starts_at AS "startsAt"
            FROM booking_app.event_sessions WHERE id=:sessionId FOR SHARE
            """, nativeQuery = true)
    Optional<SessionSale> lockSessionSale(UUID sessionId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<SessionSeat> findBySessionIdAndSeatId(UUID sessionId, UUID seatId);

    @Query(value = """
            SELECT s.* FROM booking_app.session_seats s
            JOIN booking_app.booking_items i ON i.session_seat_id = s.id
            JOIN booking_app.bookings b ON b.id = i.booking_id
            WHERE b.id = :bookingId AND b.customer_id = :customerId
            FOR UPDATE OF s
            """, nativeQuery = true)
    Optional<SessionSeat> lockSeatForBooking(UUID customerId, UUID bookingId);

    @Query(value = """
            SELECT s.* FROM booking_app.bookings b
            JOIN booking_app.booking_items i ON i.booking_id = b.id
            JOIN booking_app.session_seats s ON s.id = i.session_seat_id AND s.current_booking_id = b.id
            WHERE s.status = 'HELD' AND b.status = 'PENDING_PAYMENT' AND b.expires_at <= :cutoff
            ORDER BY b.expires_at, s.id
            LIMIT 100 FOR UPDATE OF s SKIP LOCKED
            """, nativeQuery = true)
    List<SessionSeat> lockOverdueBatch(Instant cutoff);

    @Query(value = "SELECT seat_number FROM booking_app.seats WHERE id = :seatId", nativeQuery = true)
    String seatNumber(UUID seatId);
}
