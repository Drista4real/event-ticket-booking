package vn.eventbooking;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.stream.IntStream;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.ResultActions;
import vn.eventbooking.booking.application.SeatHoldService.Selection;
import vn.eventbooking.payment.application.PaymentAttemptService;
import vn.eventbooking.payment.gateway.MockPaymentGateway;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AdmissionTest extends StoppedEventPaymentFixture {
    @Autowired PaymentAttemptService payments;
    private static final String GATES = "/api/v1/check-in/events/";
    private UUID booking;
    private UUID ticket;
    private String code;

    @BeforeEach
    void buyGroup() throws Exception {
        var choices = IntStream.rangeClosed(1, 6)
                .mapToObj(i -> new Selection(seat("A0" + i), PRICE)).toList();
        booking = holds.holdGroup(LAN, earlySession, choices).bookingId();
        var attempt = payments.open(LAN, booking, "group").attempt();
        var gateway = new MockPaymentGateway(PaymentHttpTest.SECRET, Clock.fixed(NOW, ZoneOffset.UTC));
        deliver(gateway.result("group", attempt.attemptId(), booking, attempt.amount(), MockPaymentGateway.Outcome.SUCCESS));
        ticket = payments.summary(LAN, booking).tickets().getFirst().ticketId();
        code = codeFor(ticket);
    }

    private String entry(UUID id) {
        return "/api/v1/tickets/" + id + "/entry";
    }

    private String codeFor(UUID id) throws Exception {
        String body = read(entry(id), "lan").andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.code");
    }

    private ResultActions scan(String token, UUID session, String value) throws Exception {
        return mvc.perform(post(GATES + event + "/sessions/" + session)
                .header("Authorization", bearer(token)).contentType("application/json")
                .content("{\"code\":\"" + value + "\"}"));
    }

    @Test
    void ownerOnlyAndEachSeatIsIndependent() throws Exception {
        mvc.perform(get(entry(ticket))).andExpect(status().isUnauthorized());
        read(entry(ticket), "admin").andExpect(status().isNotFound());
        read(entry(ticket), "minh").andExpect(status().isNotFound());
        assertThat(codeFor(ticket)).isEqualTo(code).isNotEqualTo(ticket.toString());
        var tickets = payments.summary(LAN, booking).tickets();
        assertThat(tickets).hasSize(6);
        var codes = new java.util.HashSet<String>();
        for (var item : tickets) codes.add(codeFor(item.ticketId()));
        assertThat(codes).hasSize(6);
        scan("mai", earlySession, code).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CHECKED_IN"))
                .andExpect(jsonPath("$.seatNumber").value("A01"));
        read(entry(ticket), "lan").andExpect(jsonPath("$.code").doesNotExist())
                .andExpect(jsonPath("$.checkedInAt").value(NOW.toString()));
        for (var item : tickets.subList(1, 6)) assertThat(codeFor(item.ticketId())).isIn(codes);
        scan("admin", earlySession, codeFor(tickets.get(1).ticketId()))
                .andExpect(jsonPath("$.status").value("CHECKED_IN"));
        assertThat(storedStatus(booking)).isEqualTo("CONFIRMED");
        assertThat(ticketCountForSession(earlySession)).isEqualTo(6);
    }

    @Test
    void checksRoleAgainAndSupportsPublicSamplesWithoutOwners() throws Exception {
        read(GATES + event, "mai").andExpect(status().isOk()).andExpect(jsonPath("$.sessions.length()").value(2));
        read(GATES + legacy, "admin").andExpect(status().isOk());
        read(GATES + legacy, "mai").andExpect(status().isNotFound());
        read(GATES + internal, "admin").andExpect(status().isNotFound());
        mvc.perform(get(GATES + event)).andExpect(status().isUnauthorized());
        for (String token : new String[]{"lan", "an"}) {
            read(GATES + event, token).andExpect(status().isNotFound());
            scan(token, earlySession, code).andExpect(status().isNotFound());
        }
        jdbc.update("DELETE FROM booking_app.admin_accounts WHERE subject=?", admin);
        scan("admin", earlySession, code).andExpect(status().isNotFound());
        jdbc.update("UPDATE booking_app.event_sessions SET event_id=? WHERE id=?", legacy, earlySession);
        scan("mai", earlySession, code).andExpect(status().isNotFound());
        event = legacy.toString();
        scan("second-admin", earlySession, code).andExpect(jsonPath("$.status").value("CHECKED_IN"));
    }

    @Test
    void enforcesBothInclusiveBoundariesEvenWhenSalesStop() throws Exception {
        seedSaleDecision(event, 1, "STOP", admin, NOW, "Kiểm tra");
        var next = codeFor(payments.summary(LAN, booking).tickets().get(1).ticketId());
        var start = Instant.parse(EARLY);
        when(clock.instant()).thenReturn(start.minusSeconds(7200).minusNanos(1000));
        scan("mai", earlySession, code).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("TOO_EARLY"));
        when(clock.instant()).thenReturn(start.minusSeconds(7200));
        scan("mai", earlySession, code).andExpect(jsonPath("$.status").value("CHECKED_IN"));
        when(clock.instant()).thenReturn(start.plusSeconds(7200).plusNanos(1000));
        scan("mai", earlySession, next).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("TOO_LATE"));
        when(clock.instant()).thenReturn(start.plusSeconds(7200));
        scan("mai", earlySession, next).andExpect(jsonPath("$.status").value("CHECKED_IN"));
    }

    @Test
    void rejectsForeignSessionAndBadCodesWithoutConsumingTicket() throws Exception {
        when(clock.instant()).thenReturn(Instant.parse(EARLY));
        scan("mai", lateSession, code).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("INVALID_TICKET"));
        scan("mai", earlySession, "oops").andExpect(status().isBadRequest());
        scan("mai", earlySession, ticket.toString()).andExpect(status().isConflict());
        assertThat(codeFor(ticket)).isEqualTo(code);
    }

    private String race(CyclicBarrier start, String role) throws Exception {
        start.await(10, TimeUnit.SECONDS);
        var body = scan(role, earlySession, code).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.status");
    }

    @Test
    void onlyOneGateAdmitsAndReplaysKeepOriginalTime() throws Exception {
        var start = new CyclicBarrier(2);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var one = pool.submit(() -> race(start, "mai"));
            var two = pool.submit(() -> race(start, "admin"));
            assertThat(java.util.List.of(one.get(15, TimeUnit.SECONDS), two.get(15, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder("CHECKED_IN", "ALREADY_USED");
        }
        when(clock.instant()).thenReturn(NOW.plusSeconds(60));
        scan("admin", earlySession, code).andExpect(jsonPath("$.status").value("ALREADY_USED"))
                .andExpect(jsonPath("$.checkedInAt").value(NOW.toString()));
        assertThat(jdbc.queryForObject("SELECT checked_by FROM booking_app.ticket_check_ins WHERE ticket_id=?",
                UUID.class, ticket)).isIn(mai, admin);
    }
}
