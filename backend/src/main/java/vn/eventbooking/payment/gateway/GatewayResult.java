package vn.eventbooking.payment.gateway;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record GatewayResult(String reference, UUID attemptId, UUID bookingId, BigDecimal amount,
                            String currency, MockPaymentGateway.Outcome outcome, Instant gatewayAt) {
    public boolean complete() {
        return reference != null && !reference.isBlank() && attemptId != null && bookingId != null
                && amount != null && currency != null && !currency.isBlank() && outcome != null && gatewayAt != null;
    }
}
