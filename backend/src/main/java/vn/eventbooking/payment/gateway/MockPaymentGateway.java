package vn.eventbooking.payment.gateway;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Clock;
import java.util.HexFormat;
import java.util.Objects;
import java.util.UUID;
import java.util.function.ToIntFunction;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

@Component
@Profile({"test", "dev"})
public class MockPaymentGateway {
    public enum Outcome { PENDING, FAILED, SUCCESS }

    public record Delivery(String body, String signature) {}

    private record Result(String reference, UUID attemptId, UUID bookingId, BigDecimal amount,
                          String currency, Outcome outcome, String gatewayAt) {}

    private final JsonMapper json = JsonMapper.builder().build();
    private final SecretKeySpec key;
    private final Clock clock;

    public MockPaymentGateway(@Value("${booking.mock-gateway.secret}") String secret, Clock clock) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (secret.isBlank() || bytes.length < 32) {
            throw new IllegalArgumentException("Configure a mock gateway secret of at least 32 bytes");
        }
        this.key = new SecretKeySpec(bytes, "HmacSHA256");
        this.clock = clock;
    }

    public Delivery result(String reference, UUID attempt, UUID booking, BigDecimal amount, Outcome outcome) {
        if (reference == null || reference.isBlank() || amount == null || amount.signum() < 0) {
            throw new IllegalArgumentException("A reference and a non-negative amount are required");
        }
        var result = new Result(reference, Objects.requireNonNull(attempt), Objects.requireNonNull(booking),
                amount, "VND", Objects.requireNonNull(outcome), clock.instant().toString());
        String body = json.writeValueAsString(result);
        return new Delivery(body, HexFormat.of().formatHex(mac(body.getBytes(StandardCharsets.UTF_8))));
    }

    public boolean verifies(byte[] payload, String signature) {
        if (signature == null || signature.length() != 64) return false;
        try {
            return MessageDigest.isEqual(mac(payload), HexFormat.of().parseHex(signature));
        } catch (IllegalArgumentException invalidHex) {
            return false;
        }
    }

    public int deliver(Delivery event, ToIntFunction<Delivery> receiver) {
        int status = receiver.applyAsInt(event);
        if (status >= 500 && status < 600) return receiver.applyAsInt(event);
        return status;
    }

    private byte[] mac(byte[] payload) {
        try {
            Mac mac = Mac.getInstance(key.getAlgorithm());
            mac.init(key);
            return mac.doFinal(payload);
        } catch (GeneralSecurityException unavailable) {
            throw new IllegalStateException("Unable to authenticate gateway result", unavailable);
        }
    }
}
