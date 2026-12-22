package vn.eventbooking.booking.api;

import java.math.BigDecimal;
import java.security.Principal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import vn.eventbooking.booking.application.BookingDetail;
import vn.eventbooking.booking.application.BookingListEntry;
import vn.eventbooking.booking.application.SeatHoldException;
import vn.eventbooking.booking.application.SeatHoldReceipt;
import vn.eventbooking.booking.application.SeatHoldService;

@RestController
@RequestMapping("/api/v1")
class SeatHoldController {
    private static final Pattern PRICE = Pattern.compile("[0-9]{1,17}(?:\\.[0-9]{1,2})?");
    private final SeatHoldService holds;

    SeatHoldController(SeatHoldService holds) {
        this.holds = holds;
    }

    record HoldError(String code) {}

    @PostMapping("/sessions/{sessionId}/holds")
    @ResponseStatus(HttpStatus.CREATED)
    SeatHoldReceipt hold(Principal principal, @PathVariable String sessionId, @RequestBody JsonNode request) {
        var customer = UUID.fromString(principal.getName());
        var session = requestId(sessionId);
        if (!request.has("seats")) {
            var single = selection(request, false);
            return holds.hold(customer, session, single.seatId(), single.expectedPrice());
        }
        var seats = request.path("seats");
        if (request.size() != 1 || !seats.isArray() || seats.size() > SeatHoldService.MAX_SEATS) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        var group = new ArrayList<SeatHoldService.Selection>();
        for (var seat : seats) group.add(selection(seat, true));
        return holds.holdGroup(customer, session, group);
    }

    private static SeatHoldService.Selection selection(JsonNode item, boolean requirePrice) {
        boolean priced = item.has("expectedPrice");
        if (!item.isObject() || !item.path("seatId").isString() || item.size() != (priced ? 2 : 1)
                || (requirePrice && !priced)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        return new SeatHoldService.Selection(requestId(item.path("seatId").stringValue()),
                expectedPrice(item.path("expectedPrice")));
    }

    @GetMapping("/bookings")
    List<BookingListEntry> myBookings(Principal principal) {
        return holds.myBookings(UUID.fromString(principal.getName()));
    }

    @GetMapping("/bookings/{bookingId}")
    ResponseEntity<BookingDetail> booking(Principal principal, @PathVariable String bookingId) {
        return ResponseEntity.of(holds.findBooking(UUID.fromString(principal.getName()), requestId(bookingId)));
    }

    @ExceptionHandler(SeatHoldException.class)
    ResponseEntity<HoldError> holdFailed(SeatHoldException exception) {
        HttpStatus status = switch (exception.reason()) {
            case INVALID_SELECTION -> HttpStatus.BAD_REQUEST;
            case SESSION_NOT_FOUND, SEAT_NOT_FOUND -> HttpStatus.NOT_FOUND;
            case SESSION_CLOSED, EVENT_SALES_STOPPED, SEAT_HELD, SEAT_SOLD, PRICE_CHANGED -> HttpStatus.CONFLICT;
        };
        return ResponseEntity.status(status).body(new HoldError(exception.reason().name()));
    }

    private static UUID requestId(String value) {
        if (!ApiIds.isUuid(value)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        return UUID.fromString(value);
    }

    private static BigDecimal expectedPrice(JsonNode value) {
        if (value == null || value.isMissingNode()) {
            return null;
        }
        if (!value.isString() || !PRICE.matcher(value.stringValue()).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        return new BigDecimal(value.stringValue());
    }
}
