package vn.eventbooking.catalog;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import vn.eventbooking.organizer.CoverUpload;

@Service
public class PublishedCovers {
    private final JdbcTemplate jdbc;

    public PublishedCovers(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // All published writes lock the same event before reading the current version.
    // The organizer API supports unconditional replacement. Admin edits are conditional.
    private void lock(UUID eventId, String ifMatch) {
        if (jdbc.queryForList("""
                SELECT id FROM booking_app.events WHERE id=? AND visibility='PUBLIC' FOR UPDATE
                """, UUID.class, eventId).isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        if (ifMatch == null) return;
        String version = jdbc.queryForObject("""
                SELECT COALESCE((SELECT version::text FROM booking_app.event_covers WHERE event_id=?), 'none')
                """, String.class, eventId);
        if (!ifMatch.equals("\"" + version + "\"")) {
            throw new ResponseStatusException(HttpStatus.PRECONDITION_FAILED);
        }
    }

    @Transactional
    public UUID replace(UUID eventId, CoverUpload upload, String ifMatch) {
        lock(eventId, ifMatch);
        UUID version = jdbc.queryForObject("""
                INSERT INTO booking_app.event_covers (event_id, content_type, content)
                VALUES (?, ?, ?)
                ON CONFLICT (event_id) DO UPDATE SET
                    content_type=EXCLUDED.content_type, content=EXCLUDED.content, version=EXCLUDED.version
                RETURNING version
                """, UUID.class, eventId, upload.contentType(), upload.content());
        jdbc.update("UPDATE booking_app.events SET image_url=? WHERE id=?", CoverUrls.publicUrl(eventId, version), eventId);
        return version;
    }

    @Transactional
    public void remove(UUID eventId, String ifMatch) {
        lock(eventId, ifMatch);
        jdbc.update("DELETE FROM booking_app.event_covers WHERE event_id=?", eventId);
        jdbc.update("UPDATE booking_app.events SET image_url=NULL WHERE id=?", eventId);
    }
}
