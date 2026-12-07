package vn.eventbooking.payment.api;

import java.security.Principal;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import vn.eventbooking.payment.application.PaymentAttemptService;

@RestController
@RequestMapping("/api/v1/bookings/{bookingId}")
class PaymentController {
    private final PaymentAttemptService payments;

    PaymentController(PaymentAttemptService payments) {
        this.payments = payments;
    }

    @PostMapping("/payments")
    ResponseEntity<PaymentAttemptService.Attempt> open(Principal principal, @PathVariable UUID bookingId,
            @RequestHeader(value = "Idempotency-Key", required = false) String key) {
        var opened = payments.open(UUID.fromString(principal.getName()), bookingId, key);
        return ResponseEntity.status(opened.created() ? HttpStatus.CREATED : HttpStatus.OK).body(opened.attempt());
    }

    @GetMapping("/payment-summary")
    PaymentAttemptService.Summary summary(Principal principal, @PathVariable UUID bookingId) {
        return payments.summary(UUID.fromString(principal.getName()), bookingId);
    }

    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<?> rejected(ResponseStatusException error) {
        return ResponseEntity.status(error.getStatusCode())
                .body(error.getReason() == null ? null : Map.of("code", error.getReason()));
    }
}
