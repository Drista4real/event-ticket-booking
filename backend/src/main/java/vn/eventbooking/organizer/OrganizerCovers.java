package vn.eventbooking.organizer;

import java.util.UUID;

import org.springframework.dao.support.DataAccessUtils;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
class OrganizerCovers {
    record Cover(String contentType, byte[] content) {}

    private final JdbcTemplate jdbc;
    private final OrganizerEvents events;

    OrganizerCovers(JdbcTemplate jdbc, OrganizerEvents events) {
        this.jdbc = jdbc;
        this.events = events;
    }

    Cover get(UUID subject, UUID eventId) {
        events.get(subject, eventId);
        return DataAccessUtils.optionalResult(jdbc.query("""
                SELECT content_type, content FROM booking_app.organizer_covers WHERE event_id=?
                """, (row, index) -> new Cover(row.getString("content_type"), row.getBytes("content")), eventId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @Transactional
    public UUID replace(UUID subject, UUID eventId, CoverUpload upload) {
        var event = events.lock(subject, eventId);
        UUID version = jdbc.queryForObject("""
                INSERT INTO booking_app.organizer_covers (event_id, content_type, content)
                VALUES (?, ?, ?)
                ON CONFLICT (event_id) DO UPDATE SET
                    content_type=EXCLUDED.content_type, content=EXCLUDED.content, version=EXCLUDED.version
                RETURNING version
                """, UUID.class, eventId, upload.contentType(), upload.content());
        if ("PUBLISHED".equals(event.state())) {
            jdbc.update("UPDATE booking_app.events SET image_url=? WHERE id=? AND visibility='PUBLIC'",
                    publicUrl(eventId, version), eventId);
        }
        return version;
    }

    static String publicUrl(UUID eventId, UUID version) {
        return "/api/v1/catalog/events/" + eventId + "/cover?v=" + version;
    }
}
