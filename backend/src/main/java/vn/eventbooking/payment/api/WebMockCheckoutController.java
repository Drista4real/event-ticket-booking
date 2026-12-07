package vn.eventbooking.payment.api;

import java.security.Principal;
import java.util.UUID;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.eventbooking.payment.application.WebMockCheckout;

@RestController
@Profile("!prod & (test | dev | demo)")
@ConditionalOnProperty("booking.mock-gateway.secret")
class WebMockCheckoutController {
    private final WebMockCheckout checkout;

    WebMockCheckoutController(WebMockCheckout checkout) {
        this.checkout = checkout;
    }

    @PostMapping("/api/v1/bookings/{bookingId}/payments/{attemptId}/simulate")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void simulate(Principal principal, @PathVariable UUID bookingId, @PathVariable UUID attemptId) {
        checkout.simulate(UUID.fromString(principal.getName()), bookingId, attemptId);
    }
}
