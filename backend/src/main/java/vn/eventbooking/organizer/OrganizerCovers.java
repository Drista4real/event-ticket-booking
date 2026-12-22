package vn.eventbooking.organizer;

import java.util.UUID;
import vn.eventbooking.catalog.PublishedCovers;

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

    private final PublishedCovers published;

    OrganizerCovers(JdbcTemplate jdbc, OrganizerEvents events, PublishedCovers published) {
        this.published = published;
        this.jdbc = jdbc;
        this.events = events;
    }

    Cover get(UUID subject, UUID eventId) {
        events.get(subject, eventId);
        return DataAccessUtils.optionalResult(jdbc.query("""
                SELECT content_type, content FROM (
                    SELECT event_id, content_type, content FROM booking_app.organizer_covers
                    UNION ALL SELECT event_id, content_type, content FROM booking_app.event_covers
                ) covers WHERE event_id=?
                """, (row, index) -> new Cover(row.getString("content_type"), row.getBytes("content")), eventId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @Transactional
    public UUID replace(UUID subject, UUID eventId, CoverUpload upload) {
        var event = events.lock(subject, eventId);
        if ("PUBLISHED".equals(event.state())) {
            return published.replace(eventId, upload, null);
        }
        return jdbc.queryForObject("""
                INSERT INTO booking_app.organizer_covers (event_id, content_type, content)
                VALUES (?, ?, ?)
                ON CONFLICT (event_id) DO UPDATE SET
                    content_type=EXCLUDED.content_type, content=EXCLUDED.content, version=EXCLUDED.version
                RETURNING version
                """, UUID.class, eventId, upload.contentType(), upload.content());
    }
}
