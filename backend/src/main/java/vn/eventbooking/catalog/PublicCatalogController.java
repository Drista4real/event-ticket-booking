package vn.eventbooking.catalog;

import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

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

    @GetMapping("/sessions/{sessionId}/seats")
    CatalogQuery.SessionSeats seats(@PathVariable UUID sessionId) {
        return catalog.seats(sessionId, CatalogQuery.Scope.PUBLIC);
    }
}
