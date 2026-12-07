package vn.eventbooking.payment.gateway;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

@Component
@ConditionalOnProperty("booking.mock-gateway.secret")
public class GatewayResultVerifier {
    private final GatewaySignature signature;
    private final ObjectMapper json;

    GatewayResultVerifier(@Value("${booking.mock-gateway.secret}") String secret, ObjectMapper json) {
        this.signature = new GatewaySignature(secret);
        this.json = json;
    }

    public GatewayResult verify(byte[] body, String mac) {
        if (!signature.verifies(body, mac)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        GatewayResult result;
        try {
            result = json.readValue(body, GatewayResult.class);
        } catch (JacksonException invalid) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        if (result == null || !result.complete()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        return result;
    }
}
