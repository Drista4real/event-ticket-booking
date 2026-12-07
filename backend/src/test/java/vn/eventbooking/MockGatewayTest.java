package vn.eventbooking;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;
import tools.jackson.databind.json.JsonMapper;
import vn.eventbooking.payment.gateway.MockPaymentGateway;

import static org.assertj.core.api.Assertions.assertThat;
import static vn.eventbooking.payment.gateway.MockPaymentGateway.Outcome;

class MockGatewayTest {
    private final String secret = UUID.randomUUID().toString();
    private final MockPaymentGateway gateway = new MockPaymentGateway(secret, PaymentTestFixture.gatewayClock());

    @Test
    void emitsRawSignedVndResultForEachOutcome() {
        UUID attempt = UUID.randomUUID();
        UUID booking = UUID.randomUUID();
        var other = new MockPaymentGateway(UUID.randomUUID().toString(), PaymentTestFixture.gatewayClock());
        for (Outcome outcome : Outcome.values()) {
            var event = gateway.result("tx-1", attempt, booking, PaymentTestFixture.BOOKED_PRICE, outcome);
            var json = JsonMapper.builder().build().readTree(event.body());
            assertThat(json.get("attemptId").asString()).isEqualTo(attempt.toString());
            assertThat(json.get("bookingId").asString()).isEqualTo(booking.toString());
            assertThat(json.get("reference").asString()).isEqualTo("tx-1");
            assertThat(json.get("amount").decimalValue()).isEqualByComparingTo(PaymentTestFixture.BOOKED_PRICE);
            assertThat(json.get("currency").asString()).isEqualTo("VND");
            assertThat(json.get("outcome").asString()).isEqualTo(outcome.name());
            assertThat(json.get("gatewayAt").asString()).isEqualTo(PaymentTestFixture.gatewayClock().instant().toString());
            byte[] raw = event.body().getBytes(StandardCharsets.UTF_8);
            assertThat(gateway.verifies(raw, event.signature())).isTrue();
            assertThat(other.verifies(raw, event.signature())).isFalse();
            assertThat(gateway.verifies((event.body() + " ").getBytes(StandardCharsets.UTF_8), event.signature())).isFalse();
            assertThat(gateway.verifies(raw, "bad signature")).isFalse();
            assertThat(gateway.verifies(raw, null)).isFalse();
        }
    }

    @Test
    void temporaryFailureRedeliversIdenticalMessageAndClientErrorStops() {
        var event = gateway.result("tx-2", UUID.randomUUID(), UUID.randomUUID(),
                PaymentTestFixture.BOOKED_PRICE, Outcome.SUCCESS);
        var received = new ArrayList<MockPaymentGateway.Delivery>();
        assertThat(gateway.deliver(event, delivery -> {
            received.add(delivery);
            return received.size() == 1 ? 503 : 200;
        })).isEqualTo(200);
        assertThat(received).containsExactly(event, event);
        received.clear();
        assertThat(gateway.deliver(event, delivery -> {
            received.add(delivery);
            return 401;
        })).isEqualTo(401);
        assertThat(received).containsExactly(event);
    }

    @ParameterizedTest
    @ValueSource(strings = {"prod", "prod,demo", "prod,dev", "prod,test"})
    void productionDoesNotRegisterSimulationControls(String profiles) {
        try (var context = new AnnotationConfigApplicationContext()) {
            context.getEnvironment().setActiveProfiles(profiles.split(","));
            context.getEnvironment().getPropertySources().addFirst(new MapPropertySource("gateway-test",
                    Map.of("booking.mock-gateway.secret", secret)));
            context.registerBean(java.time.Clock.class, PaymentTestFixture::gatewayClock);
            context.register(MockPaymentGateway.class);
            context.refresh();
            assertThat(context.getBeansOfType(MockPaymentGateway.class)).isEmpty();
        }
    }
}
