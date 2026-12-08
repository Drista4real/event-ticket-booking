package vn.eventbooking.catalog;

import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
class SessionSeatsController {
    private final CatalogQuery catalog;

    SessionSeatsController(CatalogQuery catalog) {
        this.catalog = catalog;
    }

    @GetMapping("/api/v1/sessions/{sessionId}/seats")
    CatalogQuery.SessionSeats seats(@PathVariable UUID sessionId) {
        return catalog.seats(sessionId, CatalogQuery.Scope.LEGACY);
    }
}
