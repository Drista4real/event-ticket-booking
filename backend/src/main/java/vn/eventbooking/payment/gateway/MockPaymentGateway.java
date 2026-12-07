package vn.eventbooking.payment.gateway;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.Objects;
import java.util.UUID;
import java.util.function.ToIntFunction;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

@Component
@Profile("!prod & (test | dev | demo)")
public class MockPaymentGateway {
    public enum Outcome { PENDING, FAILED, SUCCESS }

    public record Delivery(String body, String signature) {}

    private record Result(String reference, UUID attemptId, UUID bookingId, BigDecimal amount,
                          String currency, Outcome outcome, String gatewayAt) {}

    private final JsonMapper json = JsonMapper.builder().build();
    private final GatewaySignature signature;
    private final Clock clock;

    public MockPaymentGateway(@Value("${booking.mock-gateway.secret}") String secret, Clock clock) {
        this.signature = new GatewaySignature(secret);
        this.clock = clock;
    }

    public Delivery result(String reference, UUID attempt, UUID booking, BigDecimal amount, Outcome outcome) {
        if (reference == null || reference.isBlank() || amount == null || amount.signum() < 0) {
            throw new IllegalArgumentException("A reference and a non-negative amount are required");
        }
        var result = new Result(reference, Objects.requireNonNull(attempt), Objects.requireNonNull(booking),
                amount, "VND", Objects.requireNonNull(outcome), clock.instant().toString());
        String body = json.writeValueAsString(result);
        return new Delivery(body, signature.sign(body.getBytes(StandardCharsets.UTF_8)));
    }

    public boolean verifies(byte[] payload, String signature) {
        return this.signature.verifies(payload, signature);
    }

    public int deliver(Delivery event, ToIntFunction<Delivery> receiver) {
        int status = receiver.applyAsInt(event);
        if (status >= 500 && status < 600) return receiver.applyAsInt(event);
        return status;
    }
}
