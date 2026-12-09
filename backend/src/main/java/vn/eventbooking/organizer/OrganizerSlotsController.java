package vn.eventbooking.organizer;

import java.security.Principal;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api/v1/organizer/events/{eventId}/slots")
class OrganizerSlotsController {
    record SlotError(String code, String field) {}

    private final OrganizerSlots slots;

    OrganizerSlotsController(OrganizerSlots slots) {
        this.slots = slots;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    OrganizerSlots.Slot create(Principal principal, @PathVariable UUID eventId, @RequestBody JsonNode data) {
        return slots.create(UUID.fromString(principal.getName()), eventId, data);
    }

    @PatchMapping("/{slotId}")
    OrganizerSlots.Slot update(Principal principal, @PathVariable UUID eventId, @PathVariable UUID slotId,
                               @RequestBody JsonNode changes) {
        return slots.update(UUID.fromString(principal.getName()), eventId, slotId, changes);
    }

    @DeleteMapping("/{slotId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(Principal principal, @PathVariable UUID eventId, @PathVariable UUID slotId) {
        slots.delete(UUID.fromString(principal.getName()), eventId, slotId);
    }

    @ExceptionHandler(OrganizerSlots.InvalidField.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    SlotError invalidField(OrganizerSlots.InvalidField failure) {
        return new SlotError("INVALID_SLOT_FIELD", failure.field());
    }
}
