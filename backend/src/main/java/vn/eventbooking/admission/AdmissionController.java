package vn.eventbooking.admission;

import java.security.Principal;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import vn.eventbooking.booking.api.ApiIds;

@RestController
@RequestMapping("/api/v1")
class AdmissionController {
    record Scan(String code) {}

    private final AdmissionService admissions;

    AdmissionController(AdmissionService admissions) {
        this.admissions = admissions;
    }

    @GetMapping("/tickets/{ticketId}/entry")
    AdmissionService.Entry entry(Principal principal, @PathVariable UUID ticketId) {
        return admissions.entry(UUID.fromString(principal.getName()), ticketId);
    }

    @GetMapping("/check-in/events/{eventId}")
    AdmissionService.Event event(Principal principal, @PathVariable UUID eventId) {
        return admissions.event(UUID.fromString(principal.getName()), eventId);
    }

    @PostMapping("/check-in/events/{eventId}/sessions/{sessionId}")
    AdmissionService.Result checkIn(Principal principal, @PathVariable UUID eventId, @PathVariable UUID sessionId,
                                    @RequestBody Scan scan) {
        if (!ApiIds.isUuid(scan.code())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        return admissions.checkIn(UUID.fromString(principal.getName()), eventId, sessionId, UUID.fromString(scan.code()));
    }

    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<?> rejected(ResponseStatusException error) {
        return ResponseEntity.status(error.getStatusCode())
                .body(error.getReason() == null ? null : Map.of("code", error.getReason()));
    }
}
