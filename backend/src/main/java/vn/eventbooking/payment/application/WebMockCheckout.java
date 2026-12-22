package vn.eventbooking.payment.application;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import vn.eventbooking.inventory.SessionSeatRepository;
import vn.eventbooking.payment.gateway.GatewayResultVerifier;
import vn.eventbooking.payment.gateway.MockPaymentGateway;
import vn.eventbooking.payment.gateway.MockPaymentGateway.Outcome;

@Service
@Profile("!prod & (test | dev | demo)")
@ConditionalOnProperty("booking.mock-gateway.secret")
public class WebMockCheckout {
    private record Target(BigDecimal amount, String status) {}

    private final SessionSeatRepository seats;
    private final JdbcTemplate jdbc;
    private final MockPaymentGateway gateway;
    private final GatewayResultVerifier verifier;
    private final PaymentResultService payments;
    private final Outcome outcome;

    public WebMockCheckout(SessionSeatRepository seats, JdbcTemplate jdbc, MockPaymentGateway gateway,
                           GatewayResultVerifier verifier, PaymentResultService payments,
                           @Value("${booking.mock-gateway.web-outcome:SUCCESS}") Outcome outcome) {
        this.seats = seats;
        this.jdbc = jdbc;
        this.gateway = gateway;
        this.verifier = verifier;
        this.payments = payments;
        this.outcome = outcome;
    }

    @Transactional
    public void simulate(UUID customer, UUID booking, UUID attempt) {
        if (seats.lockSeatsForBooking(customer, booking).isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        Target target = jdbc.query("""
                SELECT amount, status FROM booking_app.payment_attempts WHERE id=? AND booking_id=?
                """, (row, index) -> new Target(row.getBigDecimal("amount"), row.getString("status")), attempt, booking)
                .stream().findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));

        // Locking the whole group serializes this check with verified gateway results. The first final
        // result commits its receipt and attempt status together, so replay preserves both.
        if (!"PENDING".equals(target.status())) return;
        var delivery = gateway.result("web-mock-" + attempt, attempt, booking, target.amount(), outcome);
        payments.receive(verifier.verify(delivery.body().getBytes(StandardCharsets.UTF_8), delivery.signature()));
    }
}
