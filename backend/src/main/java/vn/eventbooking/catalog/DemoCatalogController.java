package vn.eventbooking.catalog;

import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("demo & !prod")
@RequestMapping("/api/v1/demo/catalog")
class DemoCatalogController {
    private final CatalogQuery catalog;

    DemoCatalogController(CatalogQuery catalog) {
        this.catalog = catalog;
    }

    @GetMapping("/events/{eventId}")
    CatalogQuery.EventDetail event(@PathVariable UUID eventId) {
        return catalog.event(eventId, CatalogQuery.Scope.DEMO_ONLY);
    }

    @GetMapping("/sessions/{sessionId}/seats")
    CatalogQuery.SessionSeats seats(@PathVariable UUID sessionId) {
        return catalog.seats(sessionId, CatalogQuery.Scope.DEMO_ONLY);
    }
}
