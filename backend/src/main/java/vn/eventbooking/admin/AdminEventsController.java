package vn.eventbooking.admin;

import java.security.Principal;
import java.util.List;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import vn.eventbooking.admin.AdminStopSalesService.Kind;
import vn.eventbooking.booking.api.ApiIds;

@RestController
@RequestMapping("/api/v1/admin/events")
class AdminEventsController {
    private final AdminAccess access;
    private final AdminEventsQuery events;
    private final AdminStopSalesService sales;

    AdminEventsController(AdminAccess access, AdminEventsQuery events, AdminStopSalesService sales) {
        this.access = access;
        this.events = events;
        this.sales = sales;
    }

    @GetMapping
    List<AdminEventsQuery.Event> list(Principal principal, @RequestParam(name = "q", defaultValue = "") String query) {
        access.requireAdmin(UUID.fromString(principal.getName()));
        return events.search(query.strip());
    }

    @GetMapping("/{eventId}")
    AdminEventsQuery.Detail detail(Principal principal, @PathVariable String eventId) {
        access.requireAdmin(UUID.fromString(principal.getName()));
        return events.detail(eventCode(eventId)).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @PostMapping("/{eventId}/stop-sales")
    ResponseEntity<?> stop(Principal principal, @PathVariable String eventId,
                           @RequestBody(required = false) JsonNode body) {
        return change(principal, eventId, body, Kind.STOP);
    }

    @PostMapping("/{eventId}/reopen-sales")
    ResponseEntity<?> reopen(Principal principal, @PathVariable String eventId,
                             @RequestBody(required = false) JsonNode body) {
        return change(principal, eventId, body, Kind.REOPEN);
    }

    @ExceptionHandler(AdminStopSalesService.Conflict.class)
    ResponseEntity<Map<String, String>> decisionConflict(AdminStopSalesService.Conflict conflict) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("code", conflict.code().name()));
    }

    private ResponseEntity<?> change(Principal principal, String eventId, JsonNode body, Kind kind) {
        UUID admin = UUID.fromString(principal.getName());
        access.requireAdmin(admin);
        UUID event = eventCode(eventId);
        String reason = reasonFrom(body);
        if (reason.isEmpty() || reason.indexOf('\0') >= 0) {
            return ResponseEntity.badRequest().body(Map.of("field", "reason"));
        }
        JsonNode revision = body.get("expectedRevision");
        boolean legacyStop = kind == Kind.STOP && revision == null;
        if (!legacyStop && !validRevision(revision)) {
            return ResponseEntity.badRequest().body(Map.of("field", "expectedRevision"));
        }
        var result = sales.change(event, admin, reason, legacyStop ? 0 : revision.longValue(), kind);
        var decision = result.decision();
        Object response = kind == Kind.STOP
                ? new AdminEventsQuery.Stop(event, decision.adminSubject(), decision.decidedAt(), decision.reason())
                : decision;
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(response);
    }

    private static boolean validRevision(JsonNode revision) {
        return revision != null && revision.isIntegralNumber() && revision.canConvertToLong() && revision.longValue() >= 0;
    }

    private static String reasonFrom(JsonNode body) {
        if (body == null || !body.isObject() || !body.path("reason").isString()
                || body.size() != (body.has("expectedRevision") ? 2 : 1)) {
            return "";
        }
        String value = body.path("reason").stringValue();
        int start = 0;
        int end = value.length();
        while (start < end && isSpace(value.charAt(start))) {
            start++;
        }
        while (end > start && isSpace(value.charAt(end - 1))) {
            end--;
        }
        return value.substring(start, end);
    }

    private static boolean isSpace(char value) {
        return Character.isWhitespace(value) || Character.isSpaceChar(value);
    }

    private static UUID eventCode(String eventId) {
        if (!ApiIds.isUuid(eventId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        return UUID.fromString(eventId);
    }
}
