package vn.eventbooking.inventory;

import java.sql.ResultSet;
import java.sql.SQLException;

public record SessionSeatCounts(long available, long held, long sold) {
    // Join after the session alias s. Bind the snapshot time as the single parameter.
    public static final String JOIN = """
            CROSS JOIN LATERAL (
                SELECT COUNT(*) AS capacity,
                    COUNT(*) FILTER (WHERE ss.status='HELD' AND b.status='PENDING_PAYMENT'
                                     AND b.expires_at > ?) AS held,
                    COUNT(*) FILTER (WHERE ss.status='SOLD' AND b.status='CONFIRMED') AS sold
                FROM booking_app.session_seats ss
                LEFT JOIN booking_app.bookings b ON b.id=ss.current_booking_id
                WHERE ss.session_id=s.id
            ) counts
            """;

    public static SessionSeatCounts read(ResultSet row) throws SQLException {
        long held = row.getLong("held");
        long sold = row.getLong("sold");
        return new SessionSeatCounts(row.getLong("capacity") - held - sold, held, sold);
    }
}
