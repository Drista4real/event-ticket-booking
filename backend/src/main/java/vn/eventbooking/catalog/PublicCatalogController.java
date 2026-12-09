package vn.eventbooking.catalog;

import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/catalog")
class PublicCatalogController {
    private final CatalogQuery catalog;

    PublicCatalogController(CatalogQuery catalog) {
        this.catalog = catalog;
    }

    @GetMapping("/events")
    List<CatalogQuery.EventCard> events() {
        return catalog.publicEvents();
    }

    @GetMapping("/events/{eventId}")
    CatalogQuery.EventDetail event(@PathVariable UUID eventId) {
        return catalog.event(eventId, CatalogQuery.Scope.PUBLIC);
    }

    @GetMapping("/events/{eventId}/cover")
    ResponseEntity<byte[]> cover(@PathVariable UUID eventId, @RequestParam(name = "v", required = false) UUID version) {
        if (version == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        var cover = catalog.publicCover(eventId, version);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .contentType(MediaType.parseMediaType(cover.contentType())).body(cover.content());
    }

    @GetMapping("/sessions/{sessionId}/seats")
    CatalogQuery.SessionSeats seats(@PathVariable UUID sessionId) {
        return catalog.seats(sessionId, CatalogQuery.Scope.PUBLIC);
    }
}
