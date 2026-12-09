package vn.eventbooking;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.test.web.servlet.ResultActions;
import vn.eventbooking.payment.gateway.MockPaymentGateway;
import vn.eventbooking.payment.gateway.MockPaymentGateway.Outcome;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AdminEventsApiTest extends AdminEventsFixture {
    private static final String CAPABILITIES = "/api/v1/me/capabilities";

    @Test
    void checksCapabilitiesAndRejectsEveryReadByGuestsAndNonAdmins() throws Exception {
        when(decoder.decode("expired")).thenThrow(new BadJwtException("Jwt expired"));

        for (String path : new String[]{ADMIN_EVENTS, ADMIN_EVENTS + "/" + event}) {
            mvc.perform(get(path)).andExpect(status().isUnauthorized());
            read(path, "expired").andExpect(status().isUnauthorized());
            read(path, "lan").andExpect(status().isForbidden());
            read(path, "mai").andExpect(status().isForbidden());
        }
        read(CAPABILITIES, "lan").andExpect(jsonPath("$.canAdmin").value(false))
                .andExpect(jsonPath("$.canOrganize").value(false));
        read(CAPABILITIES, "mai").andExpect(jsonPath("$.canAdmin").value(false))
                .andExpect(jsonPath("$.canOrganize").value(true));
        read(CAPABILITIES, "admin").andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(jsonPath("$.canAdmin").value(true)).andExpect(jsonPath("$.canOrganize").value(false));
        read(EVENTS, "admin").andExpect(status().isForbidden());

        read(ADMIN_EVENTS + "/" + event, "admin").andExpect(status().isOk());
        jdbc.update("DELETE FROM booking_app.admin_accounts WHERE subject=?", admin);
        read(CAPABILITIES, "admin").andExpect(jsonPath("$.canAdmin").value(false));
        read(ADMIN_EVENTS + "/" + event, "admin").andExpect(status().isForbidden());
    }

    @Test
    void findsPublishedEventsByLiteralNameOrExactFullCode() throws Exception {
        search("  workshop LÀM  ").andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(jsonPath("$[*].eventId", containsInAnyOrder(event, ansEvent)));
        search(event.toUpperCase(Locale.ROOT)).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].eventId").value(event))
                .andExpect(jsonPath("$[0].organizer.subject").value(mai.toString()))
                .andExpect(jsonPath("$[0].organizer.displayName").value("Mai"))
                .andExpect(jsonPath("$[0].saleStatus").value("OPEN"));
        search(ansEvent).andExpect(jsonPath("$[0].organizer.subject").value(an.toString()))
                .andExpect(jsonPath("$[0].organizer.displayName").value(nullValue()));
        search(legacy.toString()).andExpect(jsonPath("$[0].organizer").value(nullValue()))
                .andExpect(jsonPath("$[0].saleStatus").value("CLOSED"));
        search(" ").andExpect(jsonPath("$[*].eventId", containsInAnyOrder(event, ansEvent, legacy.toString())));
        search("%_").andExpect(jsonPath("$").isEmpty());
        search(UUID.randomUUID().toString()).andExpect(jsonPath("$").isEmpty());

        for (String id : new String[]{draft, demo.toString(), internal.toString(), UUID.randomUUID().toString()}) {
            read(ADMIN_EVENTS + "/" + id, "admin").andExpect(status().isNotFound());
        }
        read(ADMIN_EVENTS + "/" + legacy, "admin").andExpect(status().isOk())
                .andExpect(jsonPath("$.sessions").isEmpty());
    }

    @Test
    void countsExactExpiryAndDistinguishesSaleStateFromSeatCounts() throws Exception {
        var sold = holds.hold(minh, earlySession, seat("A02"));
        pay(sold.bookingId());
        var held = holds.hold(LAN, earlySession, seat("A01"));

        when(clock.instant()).thenReturn(held.expiresAt().minusSeconds(1));
        detail().andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(jsonPath("$.asOf").value(held.expiresAt().minusSeconds(1).toString()))
                .andExpect(jsonPath("$.stop").value(nullValue()))
                .andExpect(jsonPath("$.sessions[0].sessionId").value(earlySession.toString()))
                .andExpect(jsonPath("$.sessions[0].startsAt").value(EARLY))
                .andExpect(jsonPath("$.sessions[0].saleStatus").value("OPEN"))
                .andExpect(jsonPath("$.sessions[0].available").value(18))
                .andExpect(jsonPath("$.sessions[0].held").value(1))
                .andExpect(jsonPath("$.sessions[0].sold").value(1))
                .andExpect(jsonPath("$.sessions[1].sessionId").value(lateSession.toString()))
                .andExpect(jsonPath("$.sessions[1].startsAt").value(LATE))
                .andExpect(jsonPath("$.sessions[1].available").value(12))
                .andExpect(jsonPath("$.sessions[1].held").value(0))
                .andExpect(jsonPath("$.sessions[1].sold").value(0));

        when(clock.instant()).thenReturn(held.expiresAt());
        detail().andExpect(jsonPath("$.sessions[0].available").value(19))
                .andExpect(jsonPath("$.sessions[0].held").value(0))
                .andExpect(jsonPath("$.sessions[0].sold").value(1));
        assertThat(storedStatus(held.bookingId())).isEqualTo("PENDING_PAYMENT");
        read(draftPath() + "/stats", "mai").andExpect(status().isOk())
                .andExpect(jsonPath("$.sessions[0].available").value(19));
        read(draftPath() + "/stats", "an").andExpect(status().isNotFound());

        jdbc.update("UPDATE booking_app.event_sessions SET sale_status='CLOSED' WHERE id=?", lateSession);
        when(clock.instant()).thenReturn(Instant.parse(EARLY));
        detail().andExpect(jsonPath("$.saleStatus").value("CLOSED"))
                .andExpect(jsonPath("$.sessions[0].saleStatus").value("CLOSED"))
                .andExpect(jsonPath("$.sessions[1].saleStatus").value("CLOSED"))
                .andExpect(jsonPath("$.sessions[1].available").value(12));
    }

    @Test
    void showsTheFirstDecisionOnlyToAdminsEvenAfterTheActingAdminLosesAccess() throws Exception {
        jdbc.update("""
                INSERT INTO booking_app.event_sales_stops (event_id, admin_subject, stopped_at, reason)
                VALUES (?, ?, ?, 'Sự kiện trùng')
                """, UUID.fromString(event), admin, Timestamp.from(NOW));
        jdbc.update("DELETE FROM booking_app.admin_accounts WHERE subject=?", admin);
        read(ADMIN_EVENTS + "/" + event, "second-admin").andExpect(status().isOk())
                .andExpect(jsonPath("$.saleStatus").value("STOPPED"))
                .andExpect(jsonPath("$.sessions[*].saleStatus", containsInAnyOrder("CLOSED", "CLOSED")))
                .andExpect(jsonPath("$.sessions[0].available").value(20))
                .andExpect(jsonPath("$.stop.eventId").value(event))
                .andExpect(jsonPath("$.stop.adminSubject").value(admin.toString()))
                .andExpect(jsonPath("$.stop.stoppedAt").value(NOW.toString()))
                .andExpect(jsonPath("$.stop.reason").value("Sự kiện trùng"));
        read(ADMIN_EVENTS + "/" + event, "mai").andExpect(status().isForbidden());
        read(ADMIN_EVENTS, "second-admin").andExpect(jsonPath("$[?(@.eventId == '" + event + "')].saleStatus")
                .value(containsInAnyOrder("STOPPED")));
    }

    private ResultActions search(String query) throws Exception {
        return mvc.perform(get(ADMIN_EVENTS).param("q", query).header("Authorization", bearer("admin")));
    }

    private ResultActions detail() throws Exception {
        return read(ADMIN_EVENTS + "/" + event, "admin");
    }

    private void pay(UUID bookingId) throws Exception {
        String body = mvc.perform(post("/api/v1/bookings/{id}/payments", bookingId)
                        .header("Authorization", bearer("minh")).header("Idempotency-Key", "admin-stats-sale"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        UUID attempt = UUID.fromString(JsonPath.read(body, "$.attemptId"));
        var gateway = new MockPaymentGateway(PaymentHttpTest.SECRET, clock);
        var result = gateway.result("admin-stats-" + attempt, attempt, bookingId, new BigDecimal("150000"), Outcome.SUCCESS);
        mvc.perform(post("/api/v1/payment-gateway/results").contentType(MediaType.APPLICATION_JSON)
                        .header("X-Gateway-Signature", result.signature()).content(result.body()))
                .andExpect(status().isOk());
    }
}
