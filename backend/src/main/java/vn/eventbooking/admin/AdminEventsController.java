package vn.eventbooking.admin;

import java.security.Principal;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import vn.eventbooking.booking.api.ApiIds;

@RestController
@RequestMapping("/api/v1/admin/events")
class AdminEventsController {
    private final AdminAccess access;
    private final AdminEventsQuery events;

    AdminEventsController(AdminAccess access, AdminEventsQuery events) {
        this.access = access;
        this.events = events;
    }

    @GetMapping
    List<AdminEventsQuery.Event> list(Principal principal, @RequestParam(name = "q", defaultValue = "") String query) {
        access.requireAdmin(UUID.fromString(principal.getName()));
        return events.search(query.strip());
    }

    @GetMapping("/{eventId}")
    AdminEventsQuery.Detail detail(Principal principal, @PathVariable String eventId) {
        access.requireAdmin(UUID.fromString(principal.getName()));
        if (!ApiIds.isUuid(eventId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        return events.detail(UUID.fromString(eventId)).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }
}
