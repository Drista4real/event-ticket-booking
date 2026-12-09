package vn.eventbooking.admin;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class AdminAccess {
    private final JdbcTemplate jdbc;

    public AdminAccess(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public boolean canAdmin(UUID subject) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM booking_app.admin_accounts WHERE subject=?)
                """, Boolean.class, subject));
    }

    void requireAdmin(UUID subject) {
        if (!canAdmin(subject)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
    }
}
