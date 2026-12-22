package vn.eventbooking.account;

import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
class Avatars {
    private final JdbcTemplate jdbc;

    Avatars(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    Optional<byte[]> find(UUID subject) {
        return jdbc.query("SELECT jpeg FROM booking_app.account_avatars WHERE user_id = ?",
                (row, index) -> row.getBytes(1), subject).stream().findFirst();
    }

    void save(UUID subject, byte[] jpeg) {
        jdbc.update("""
                INSERT INTO booking_app.account_avatars (user_id, jpeg) VALUES (?, ?)
                ON CONFLICT (user_id) DO UPDATE SET jpeg = EXCLUDED.jpeg
                """, subject, jpeg);
    }

    void remove(UUID subject) {
        jdbc.update("DELETE FROM booking_app.account_avatars WHERE user_id = ?", subject);
    }
}
