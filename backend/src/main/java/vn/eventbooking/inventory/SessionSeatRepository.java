package vn.eventbooking.inventory;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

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
            FROM booking_app.event_sessions WHERE id=:sessionId FOR NO KEY UPDATE
            """, nativeQuery = true)
    Optional<SessionSale> lockSessionSale(UUID sessionId);

    // Lock both the selection and the rest of any old holds. Every writer takes rows in id order.
    @Query(value = """
            SELECT s.* FROM booking_app.session_seats s
            WHERE s.session_id = :sessionId AND (s.seat_id IN (:seatIds) OR s.current_booking_id IN (
                SELECT h.current_booking_id FROM booking_app.session_seats h
                WHERE h.session_id = :sessionId AND h.seat_id IN (:seatIds) AND h.status = 'HELD'
            ))
            ORDER BY s.id FOR UPDATE OF s
            """, nativeQuery = true)
    List<SessionSeat> lockForHold(UUID sessionId, Collection<UUID> seatIds);

    @Query(value = """
            SELECT s.* FROM booking_app.session_seats s
            JOIN booking_app.booking_items i ON i.session_seat_id = s.id
            JOIN booking_app.bookings b ON b.id = i.booking_id
            WHERE b.id = :bookingId AND b.customer_id = :customerId
            ORDER BY s.id FOR UPDATE OF s
            """, nativeQuery = true)
    List<SessionSeat> lockSeatsForBooking(UUID customerId, UUID bookingId);

    @Query(value = """
            SELECT s.* FROM booking_app.session_seats s
            WHERE s.status = 'HELD' AND s.current_booking_id IN (
                SELECT b.id FROM booking_app.bookings b
                WHERE b.status = 'PENDING_PAYMENT' AND b.expires_at <= :cutoff
                ORDER BY b.expires_at, b.id LIMIT 100
            )
            ORDER BY s.id FOR UPDATE OF s
            """, nativeQuery = true)
    List<SessionSeat> lockOverdueBatch(Instant cutoff);
}
