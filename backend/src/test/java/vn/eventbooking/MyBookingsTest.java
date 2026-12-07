package vn.eventbooking;

import java.util.Comparator;
import java.util.List;
import java.util.UUID;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;
import vn.eventbooking.payment.gateway.MockPaymentGateway.Outcome;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class MyBookingsTest extends PaymentHttpTest {
    @Test
    void emptyHistoryRequiresAuthenticationAndCannotSelectAnotherCustomer() throws Exception {
        mvc.perform(get("/api/v1/bookings")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/bookings").param("customerId", LINH.toString())
                        .header("Authorization", "Bearer " + MINH))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(content().json("[]"));
    }

    @Test
    void returnsOriginalPriceLegacySessionAndOnlyTheCustomersOwnTicket() throws Exception {
        UUID event = UUID.randomUUID();
        jdbc.update("INSERT INTO booking_app.events (id, name) VALUES (?, ?)", event, "Đêm nhạc");
        jdbc.update("UPDATE booking_app.event_sessions SET event_id=? WHERE id=?", event, LATE_SESSION);
        jdbc.update("UPDATE booking_app.session_seats SET price=99999999999999999.99 WHERE session_id=?", LATE_SESSION);
        when(clock.instant()).thenReturn(START.plusSeconds(60));
        var newer = holds.hold(LINH, LATE_SESSION, SEAT);
        String body = open(newer.bookingId(), LINH, "checkout").andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        UUID attempt = UUID.fromString(JsonPath.read(body, "$.attemptId"));
        callback(gateway.result("payment-history", attempt, newer.bookingId(),
                new java.math.BigDecimal("99999999999999999.99"), Outcome.SUCCESS)).andExpect(status().isOk());
        jdbc.update("UPDATE booking_app.session_seats SET price=10 WHERE session_id=?", LATE_SESSION);

        history(LINH).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].bookingId").value(newer.bookingId().toString()))
                .andExpect(jsonPath("$[0].eventName").value("Đêm nhạc"))
                .andExpect(jsonPath("$[0].sessionId").value(LATE_SESSION.toString()))
                .andExpect(jsonPath("$[0].startsAt").value("2026-12-01T14:00:00Z"))
                .andExpect(jsonPath("$[0].seatId").value(SEAT.toString()))
                .andExpect(jsonPath("$[0].seatNumber").value("A01"))
                .andExpect(jsonPath("$[0].bookedPrice").value("99999999999999999.99"))
                .andExpect(jsonPath("$[0].currency").value("VND"))
                .andExpect(jsonPath("$[0].expiresAt").value(newer.expiresAt().toString()))
                .andExpect(jsonPath("$[0].status").value("CONFIRMED"))
                .andExpect(jsonPath("$[0].ticketCount").value(1))
                .andExpect(jsonPath("$[1].bookingId").value(booking.toString()))
                .andExpect(jsonPath("$[1].eventName").value("Suất cũ"))
                .andExpect(jsonPath("$[1].expiresAt").value(DEADLINE.toString()))
                .andExpect(jsonPath("$[1].status").value("PENDING_PAYMENT"))
                .andExpect(jsonPath("$[1].ticketCount").value(0));

        when(clock.instant()).thenReturn(DEADLINE);
        history(LINH).andExpect(jsonPath("$[0].status").value("CONFIRMED"))
                .andExpect(jsonPath("$[0].ticketCount").value(1))
                .andExpect(jsonPath("$[1].status").value("EXPIRED"))
                .andExpect(jsonPath("$[1].ticketCount").value(0));
        assertThat(storedStatus(booking)).isEqualTo("PENDING_PAYMENT");

        var minh = holds.hold(MINH, SESSION, SEAT);
        history(MINH).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].bookingId").value(minh.bookingId().toString()))
                .andExpect(jsonPath("$[0].ticketCount").value(0));
        history(LINH).andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[1].bookingId").value(booking.toString()))
                .andExpect(jsonPath("$[1].status").value("EXPIRED"));
        detail(newer.bookingId(), MINH).andExpect(status().isNotFound());
        summary(newer.bookingId(), MINH).andExpect(status().isNotFound());
        detail(minh.bookingId(), LINH).andExpect(status().isNotFound());
        summary(minh.bookingId(), LINH).andExpect(status().isNotFound());
        assertThat(owner()).isEqualTo(minh.bookingId());
    }

    @Test
    void sortsSameTimeOrdersByIdWhenTheHoldTimeTies() throws Exception {
        var sameTime = holds.hold(LINH, LATE_SESSION, SEAT);
        var ids = List.of(booking.toString(), sameTime.bookingId().toString()).stream()
                .sorted(Comparator.reverseOrder()).toList();
        history(LINH).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].bookingId").value(ids.getFirst()))
                .andExpect(jsonPath("$[1].bookingId").value(ids.getLast()));
    }

    private ResultActions history(UUID user) throws Exception {
        return mvc.perform(get("/api/v1/bookings").header("Authorization", "Bearer " + user));
    }

    private ResultActions detail(UUID order, UUID user) throws Exception {
        return mvc.perform(get("/api/v1/bookings/{bookingId}", order).header("Authorization", "Bearer " + user));
    }
}
