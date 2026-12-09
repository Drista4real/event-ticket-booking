package vn.eventbooking;

import java.util.UUID;
import java.sql.Timestamp;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.availability.AvailabilityChangeEvent;
import org.springframework.boot.availability.ReadinessState;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.ResultActions;
import vn.eventbooking.payment.gateway.MockPaymentGateway.Outcome;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ActiveProfiles("demo")
@TestPropertySource(properties = {
        "spring.flyway.enabled=true",
        "spring.web.resources.static-locations=classpath:/demo-profile/"
})
class DemoProfileTest extends PaymentHttpTest {
    @Autowired ApplicationContext context;

    @Test
    void demoCatalogRequiresAuthenticationAndChecksFixtureScope() throws Exception {
        UUID fixture = UUID.randomUUID();
        UUID session = UUID.randomUUID();
        UUID published = UUID.randomUUID();
        jdbc.update("INSERT INTO booking_app.events (id,name,visibility) VALUES (?, ?, 'DEMO_ONLY'), (?, ?, 'PUBLIC')",
                fixture, "Demo fixture", published, "Concert");
        jdbc.update("INSERT INTO booking_app.event_sessions(id,event_id,starts_at,sale_status) VALUES (?,?,?,'OPEN')",
                session, fixture, Timestamp.from(START.plusSeconds(3600)));
        String detail = "/api/v1/demo/catalog/events/{eventId}";
        String seats = "/api/v1/demo/catalog/sessions/{sessionId}/seats";
        mvc.perform(get(detail, fixture)).andExpect(status().isUnauthorized());
        mvc.perform(get(seats, session)).andExpect(status().isUnauthorized());
        mvc.perform(get(detail, fixture).header("Authorization", "Bearer " + LINH))
                .andExpect(status().isOk()).andExpect(jsonPath("$.sessions[0].sessionId").value(session.toString()));
        mvc.perform(get(seats, session).header("Authorization", "Bearer " + LINH))
                .andExpect(status().isOk()).andExpect(jsonPath("$.seats").isEmpty());
        mvc.perform(get(detail, published).header("Authorization", "Bearer " + LINH))
                .andExpect(status().isNotFound());
        mvc.perform(get(seats, SESSION).header("Authorization", "Bearer " + LINH))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/catalog/events/{eventId}", fixture)).andExpect(status().isNotFound());
    }

    @Test
    void browserCanLoadTheEntryAndAssetsWithoutOpeningTheApi() throws Exception {
        mvc.perform(get("/")).andExpect(status().isOk()).andExpect(forwardedUrl("index.html"));
        mvc.perform(get("/admin")).andExpect(status().isFound()).andExpect(redirectedUrl("/#/admin"));
        mvc.perform(post("/admin")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/admin/events")).andExpect(status().isUnauthorized());
        mvc.perform(get("/index.html")).andExpect(status().isOk())
                .andExpect(content().string(containsString("/assets/entry.js")));
        mvc.perform(get("/assets/entry.js")).andExpect(status().isOk())
                .andExpect(content().string(containsString("demo-entry")));
        mvc.perform(get("/private.txt")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/events")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/bookings")).andExpect(status().isUnauthorized());
        mvc.perform(post("/healthz")).andExpect(status().isUnauthorized());
    }

    @Test
    void readinessReportsOnlyStatusAndWaitsUntilTheApplicationIsReady() throws Exception {
        mvc.perform(get("/healthz")).andExpect(status().isOk())
                .andExpect(content().json("""
                        {"status":"UP"}
                        """, org.springframework.test.json.JsonCompareMode.STRICT));
        AvailabilityChangeEvent.publish(context, ReadinessState.REFUSING_TRAFFIC);
        try {
            mvc.perform(get("/healthz")).andExpect(status().isServiceUnavailable())
                    .andExpect(content().json("""
                            {"status":"NOT_READY"}
                            """, org.springframework.test.json.JsonCompareMode.STRICT));
        } finally {
            AvailabilityChangeEvent.publish(context, ReadinessState.ACCEPTING_TRAFFIC);
        }
    }

    @Test
    void ownerCanPayOnTheDemoAndReplayTheResultWithoutAnExtraTicket() throws Exception {
        UUID attempt = checkout();
        simulate(attempt, null).andExpect(status().isUnauthorized());
        simulate(attempt, MINH).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/bookings/{id}", booking).header("Authorization", "Bearer " + MINH))
                .andExpect(status().isNotFound());
        summary(booking, MINH).andExpect(status().isNotFound());

        simulate(attempt, LINH).andExpect(status().isNoContent());
        simulate(attempt, LINH).andExpect(status().isNoContent());
        summary(booking, LINH).andExpect(jsonPath("$.bookingStatus").value("CONFIRMED"))
                .andExpect(jsonPath("$.attempts[0].status").value("SUCCESS"))
                .andExpect(jsonPath("$.tickets.length()").value(1))
                .andExpect(jsonPath("$.tickets[0].seatNumber").value("A01"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.payment_receipts WHERE applied_booking_id=?",
                Integer.class, booking)).isOne();
    }

    @Test
    void publicCallbackDoesNotApplyEvenAValidSignedResultInDemo() throws Exception {
        UUID attempt = checkout();
        var signed = gateway.result("outside-demo", attempt, booking, BOOKED_PRICE, Outcome.SUCCESS);
        callback(signed).andExpect(status().isNotFound());
        summary(booking, LINH).andExpect(jsonPath("$.bookingStatus").value("PENDING_PAYMENT"))
                .andExpect(jsonPath("$.attempts[0].status").value("PENDING"))
                .andExpect(jsonPath("$.tickets").isEmpty());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.payment_receipts WHERE attempt_id=?",
                Integer.class, attempt)).isZero();
    }

    @Test
    void aThreeMinuteHoldCanBeRebookedAtItsDeadline() throws Exception {
        var deadline = START.plusSeconds(180);
        mvc.perform(get("/api/v1/bookings/{id}", booking).header("Authorization", "Bearer " + LINH))
                .andExpect(status().isOk()).andExpect(jsonPath("$.expiresAt").value(deadline.toString()));
        when(clock.instant()).thenReturn(deadline);
        var replacement = holds.hold(MINH, SESSION, SEAT);
        assertThat(storedStatus(booking)).isEqualTo("EXPIRED");
        assertThat(owner()).isEqualTo(replacement.bookingId());
    }

    private UUID checkout() throws Exception {
        String body = open(booking, LINH, "demo-004").andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return UUID.fromString(JsonPath.read(body, "$.attemptId"));
    }

    private ResultActions simulate(UUID attempt, UUID customer) throws Exception {
        var request = post("/api/v1/bookings/{id}/payments/{attemptId}/simulate", booking, attempt);
        if (customer != null) request.header("Authorization", "Bearer " + customer);
        return mvc.perform(request);
    }
}
