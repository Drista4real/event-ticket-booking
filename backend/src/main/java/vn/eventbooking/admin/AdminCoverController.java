package vn.eventbooking.admin;

import java.security.Principal;
import java.util.UUID;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import vn.eventbooking.catalog.CoverUrls;
import vn.eventbooking.catalog.PublishedCovers;
import vn.eventbooking.organizer.CoverUpload;

@RestController
@RequestMapping("/api/v1/admin/events/{eventId}/cover")
class AdminCoverController {
    private final AdminAccess access;
    private final PublishedCovers covers;
    private final JdbcTemplate jdbc;

    AdminCoverController(AdminAccess access, PublishedCovers covers, JdbcTemplate jdbc) {
        this.access = access;
        this.covers = covers;
        this.jdbc = jdbc;
    }

    @GetMapping
    ResponseEntity<byte[]> preview(Principal principal, @PathVariable UUID eventId, @RequestParam UUID v) {
        access.requireAdmin(UUID.fromString(principal.getName()));
        return jdbc.query("""
                SELECT c.content_type, c.content FROM booking_app.event_covers c
                JOIN booking_app.events e ON e.id=c.event_id
                WHERE e.id=? AND e.visibility='PUBLIC' AND c.version=?
                """, (row, index) -> ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .contentType(MediaType.parseMediaType(row.getString("content_type"))).body(row.getBytes("content")),
                eventId, v).stream().findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @PutMapping
    AdminEventsQuery.Cover replace(Principal principal, @PathVariable UUID eventId, HttpServletRequest request) {
        String match = requireEdit(principal, request);
        UUID version = covers.replace(eventId, CoverUpload.read(request), match);
        return new AdminEventsQuery.Cover(version, CoverUrls.publicUrl(eventId, version));
    }

    @DeleteMapping
    ResponseEntity<Void> remove(Principal principal, @PathVariable UUID eventId, HttpServletRequest request) {
        covers.remove(eventId, requireEdit(principal, request));
        return ResponseEntity.noContent().build();
    }

    private String requireEdit(Principal principal, HttpServletRequest request) {
        access.requireAdmin(UUID.fromString(principal.getName()));
        String match = request.getHeader("If-Match");
        if (match == null) throw new ResponseStatusException(HttpStatus.PRECONDITION_REQUIRED);
        return match;
    }
}
