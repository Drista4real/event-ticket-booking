package vn.eventbooking.payment.api;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.*;
import vn.eventbooking.payment.application.PaymentResultService;
import vn.eventbooking.payment.gateway.GatewayResultVerifier;

@RestController
@Profile("!demo & !prod")
@ConditionalOnProperty("booking.mock-gateway.secret")
class GatewayResultController {
    private final GatewayResultVerifier verifier;
    private final PaymentResultService payments;

    GatewayResultController(GatewayResultVerifier verifier, PaymentResultService payments) {
        this.verifier = verifier;
        this.payments = payments;
    }

    @PostMapping(value = "/api/v1/payment-gateway/results", consumes = "application/json")
    void receive(@RequestBody byte[] body, @RequestHeader(value = "X-Gateway-Signature", required = false) String mac) {
        payments.receive(verifier.verify(body, mac));
    }
}
