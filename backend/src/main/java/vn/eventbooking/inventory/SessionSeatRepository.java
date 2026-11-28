package vn.eventbooking.inventory;

import java.util.Optional;
import java.util.UUID;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface SessionSeatRepository extends Repository<SessionSeat, UUID> {
    @Query(value = "SELECT sale_status FROM booking_app.event_sessions WHERE id = :sessionId FOR SHARE",
            nativeQuery = true)
    Optional<String> lockSessionSaleStatus(UUID sessionId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<SessionSeat> findBySessionIdAndSeatId(UUID sessionId, UUID seatId);

    @Query(value = "SELECT seat_number FROM booking_app.seats WHERE id = :seatId", nativeQuery = true)
    String seatNumber(UUID seatId);
}
