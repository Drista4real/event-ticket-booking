package vn.eventbooking.organizer;

import java.security.Principal;
import java.util.UUID;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/organizer/events/{eventId}/cover")
class OrganizerCoverController {
    record SavedCover(UUID version) {}

    private final OrganizerEvents events;
    private final OrganizerCovers covers;

    OrganizerCoverController(OrganizerEvents events, OrganizerCovers covers) {
        this.events = events;
        this.covers = covers;
    }

    @GetMapping
    ResponseEntity<byte[]> cover(Principal principal, @PathVariable UUID eventId) {
        var cover = covers.get(UUID.fromString(principal.getName()), eventId);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .contentType(MediaType.parseMediaType(cover.contentType()))
                .body(cover.content());
    }

    @PutMapping
    SavedCover replace(Principal principal, @PathVariable UUID eventId, HttpServletRequest request) {
        UUID subject = UUID.fromString(principal.getName());
        events.get(subject, eventId);
        return new SavedCover(covers.replace(subject, eventId, CoverUpload.read(request)));
    }
}
