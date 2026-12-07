package vn.eventbooking.payment.api;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;
import vn.eventbooking.payment.application.PaymentResultService;
import vn.eventbooking.payment.gateway.GatewayResult;
import vn.eventbooking.payment.gateway.GatewaySignature;

@RestController
@ConditionalOnProperty("booking.mock-gateway.secret")
class GatewayResultController {
    private final GatewaySignature signature;
    private final ObjectMapper json;
    private final PaymentResultService payments;

    GatewayResultController(@Value("${booking.mock-gateway.secret}") String secret, ObjectMapper json,
                            PaymentResultService payments) {
        this.signature = new GatewaySignature(secret);
        this.json = json;
        this.payments = payments;
    }

    @PostMapping(value = "/api/v1/payment-gateway/results", consumes = "application/json")
    void receive(@RequestBody byte[] body, @RequestHeader(value = "X-Gateway-Signature", required = false) String mac) {
        if (!signature.verifies(body, mac)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        GatewayResult result;
        try {
            result = json.readValue(body, GatewayResult.class);
        } catch (JacksonException invalid) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        if (result == null || !result.complete()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        payments.receive(result);
    }
}
