package vn.eventbooking.payment.gateway;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

public final class GatewaySignature {
    private final SecretKeySpec key;

    public GatewaySignature(String secret) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (secret.isBlank() || bytes.length < 32) {
            throw new IllegalArgumentException("Configure a gateway secret of at least 32 bytes");
        }
        this.key = new SecretKeySpec(bytes, "HmacSHA256");
    }

    String sign(byte[] payload) {
        return HexFormat.of().formatHex(mac(payload));
    }

    public boolean verifies(byte[] payload, String signature) {
        if (signature == null || signature.length() != 64) return false;
        try {
            return MessageDigest.isEqual(mac(payload), HexFormat.of().parseHex(signature));
        } catch (IllegalArgumentException invalidHex) {
            return false;
        }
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
