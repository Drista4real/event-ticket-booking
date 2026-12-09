package vn.eventbooking.organizer;

import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api/v1")
class OrganizerEventsController {
    record Capabilities(boolean canOrganize) {}
    record NewEvent(JsonNode name) {}
    record PublishErrors(List<OrganizerPublishingService.Issue> errors) {}

    private final OrganizerEvents events;
    private final OrganizerPublishingService publishing;
    private final OrganizerStatsQuery stats;

    OrganizerEventsController(OrganizerEvents events, OrganizerPublishingService publishing, OrganizerStatsQuery stats) {
        this.events = events;
        this.publishing = publishing;
        this.stats = stats;
    }

    @GetMapping("/me/capabilities")
    Capabilities capabilities(Principal principal) {
        return new Capabilities(events.canOrganize(subject(principal)));
    }

    @GetMapping("/organizer/events")
    List<OrganizerEvents.Summary> list(Principal principal) {
        return events.list(subject(principal));
    }

    @PostMapping("/organizer/events")
    @ResponseStatus(HttpStatus.CREATED)
    OrganizerEvents.Event create(Principal principal, @RequestBody NewEvent event) {
        return events.create(subject(principal), event.name());
    }

    @GetMapping("/organizer/events/{id}")
    OrganizerEvents.Details get(Principal principal, @PathVariable UUID id) {
        return events.details(subject(principal), id);
    }

    @PatchMapping("/organizer/events/{id}")
    OrganizerEvents.Event update(Principal principal, @PathVariable UUID id, @RequestBody JsonNode changes) {
        return events.update(subject(principal), id, changes);
    }

    @PostMapping("/organizer/events/{id}/publish")
    OrganizerPublishingService.Published publish(Principal principal, @PathVariable UUID id) {
        return publishing.publish(subject(principal), id);
    }

    @GetMapping("/organizer/events/{id}/stats")
    OrganizerStatsQuery.Snapshot stats(Principal principal, @PathVariable UUID id) {
        return stats.read(subject(principal), id);
    }

    @ExceptionHandler(OrganizerPublishingService.IncompleteEvent.class)
    @ResponseStatus(HttpStatus.UNPROCESSABLE_CONTENT)
    PublishErrors publishErrors(OrganizerPublishingService.IncompleteEvent error) {
        return new PublishErrors(error.issues());
    }

    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<?> rejected(ResponseStatusException error) {
        return ResponseEntity.status(error.getStatusCode())
                .body(error.getReason() == null ? null : Map.of("code", error.getReason()));
    }

    private static UUID subject(Principal principal) {
        return UUID.fromString(principal.getName());
    }
}
