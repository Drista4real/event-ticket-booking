package vn.eventbooking.catalog;

import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/events")
class EventCatalogController {
    private final CatalogQuery catalog;

    EventCatalogController(CatalogQuery catalog) {
        this.catalog = catalog;
    }

    @GetMapping
    List<CatalogQuery.Event> events() {
        return catalog.legacyEvents();
    }

    @GetMapping("/{eventId}/sessions")
    List<CatalogQuery.Session> sessions(@PathVariable UUID eventId) {
        return catalog.legacySessions(eventId);
    }
}
