package vn.eventbooking;

import java.math.BigDecimal;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.ResultActions;
import vn.eventbooking.booking.application.SeatExpiryService;
import vn.eventbooking.payment.gateway.MockPaymentGateway.Outcome;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class MultiSeatBookingTest extends PaymentHttpTest {
    @Autowired SeatExpiryService expiry;

    @BeforeEach
    void addInventory() {
        // A01 is already held by the shared one-seat fixture.
        for (int i = 2; i <= 8; i++) {
            jdbc.update("INSERT INTO booking_app.seats VALUES (?, ?, ?)", seat(i), SESSION, "A0" + i);
            jdbc.update("""
                    INSERT INTO booking_app.session_seats(id, session_id, seat_id, price)
                    VALUES (gen_random_uuid(), ?, ?, ?)
                    """, SESSION, seat(i), price(i));
        }
    }

    private UUID seat(int n) { return new UUID(1, n); }

    private BigDecimal price(int n) {
        return n < 4 ? new BigDecimal(n == 2 ? "150000.25" : "180000.75")
                : new BigDecimal("99999999999999999.00");
    }

    private String group(int... numbers) {
        return IntStream.of(numbers).mapToObj(i ->
                "{\"seatId\":\"" + seat(i) + "\",\"expectedPrice\":\"" + price(i) + "\"}")
                .collect(Collectors.joining(",", "{\"seats\":[", "]}"));
    }

    private ResultActions send(UUID user, String body) throws Exception {
        return mvc.perform(post("/api/v1/sessions/{id}/holds", SESSION)
                .header("Authorization", "Bearer " + user).contentType("application/json").content(body));
    }

    private UUID hold(int... numbers) throws Exception {
        String json = send(MINH, group(numbers)).andExpect(status().isCreated())
                .andExpect(jsonPath("$.items.length()").value(numbers.length))
                .andReturn().getResponse().getContentAsString();
        return UUID.fromString(JsonPath.read(json, "$.bookingId"));
    }

    private UUID pay(UUID id, String key) throws Exception {
        String json = open(id, MINH, key).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return UUID.fromString(JsonPath.read(json, "$.attemptId"));
    }

    private int count(String state) {
        return jdbc.queryForObject("SELECT count(*) FROM booking_app.session_seats WHERE session_id=? AND status=?",
                Integer.class, SESSION, state);
    }

    @Test
    void rejectsInvalidGroupsAndRollsBackTheWholeRequest() throws Exception {
        for (String invalid : new String[]{group(), group(2, 2), group(2, 3, 4, 5, 6, 7, 8),
                group(2).replace("150000.25", "x"), group(2).replace(",\"expectedPrice\":\"150000.25\"", ""),
                "{\"seats\":[null]}", "{\"seatId\":\"" + SEAT + "\"," + group(2).substring(1)}) {
            send(MINH, invalid).andExpect(status().isBadRequest());
        }
        send(MINH, group(2, 9)).andExpect(status().isNotFound());
        send(MINH, group(2, 3).replace("180000.75", "180000.00")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PRICE_CHANGED"));
        assertThat(count("AVAILABLE")).isEqualTo(7);
        assertThat(holds.myBookings(MINH)).isEmpty();
    }

    @Test
    void overlappingGroupsCannotSplitTheInventory() throws Exception {
        var start = new CyclicBarrier(2);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var first = pool.submit(() -> {
                start.await(5, TimeUnit.SECONDS);
                return send(MINH, group(2, 3)).andReturn().getResponse().getStatus();
            });
            var second = pool.submit(() -> {
                start.await(5, TimeUnit.SECONDS);
                return send(LINH, group(4, 3)).andReturn().getResponse().getStatus();
            });
            assertThat(new Integer[]{first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS)})
                    .containsExactlyInAnyOrder(201, 409);
        }
        assertThat(count("HELD")).isEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.bookings", Integer.class)).isEqualTo(2);
    }

    @ParameterizedTest
    @ValueSource(ints = {2, 6})
    void pricesAndIssuesOneTicketForEachSeatOnce(int size) throws Exception {
        int[] group = IntStream.range(2, 2 + size).toArray();
        UUID id = hold(group);
        BigDecimal total = IntStream.of(group).mapToObj(this::price).reduce(BigDecimal.ZERO, BigDecimal::add);
        mvc.perform(get("/api/v1/bookings/{id}", id).header("Authorization", "Bearer " + MINH))
                .andExpect(status().isOk()).andExpect(jsonPath("$.bookedPrice").value(total.toPlainString()))
                .andExpect(jsonPath("$.items.length()").value(size));
        summary(id, LINH).andExpect(status().isNotFound());
        UUID failed = pay(id, "try");
        callback(gateway.result("failed", failed, id, total, Outcome.FAILED)).andExpect(status().isOk());
        UUID attempt = pay(id, "retry");
        var result = gateway.result("paid", attempt, id, total, Outcome.SUCCESS);
        callback(result).andExpect(status().isOk());
        callback(result).andExpect(status().isOk());
        var response = summary(id, MINH).andExpect(status().isOk())
                .andExpect(jsonPath("$.tickets.length()").value(size));
        for (int i = 0; i < size; i++) {
            response.andExpect(jsonPath("$.tickets[" + i + "].seatNumber").value("A0" + group[i]));
        }
        assertThat(count("SOLD")).isEqualTo(size);
        assertThat(holds.myBookings(MINH)).singleElement().satisfies(entry -> {
            assertThat(entry.ticketCount()).isEqualTo(size);
            assertThat(entry.bookedPrice()).isEqualByComparingTo(total);
        });
        send(LINH, group(8, 2)).andExpect(status().isConflict());
        assertThat(count("AVAILABLE")).isEqualTo(7 - size);
    }

    @Test
    void reclaimingOneSeatReleasesSiblingsAndLateMoneyCannotSellThem() throws Exception {
        UUID id = hold(2, 3);
        UUID attempt = pay(id, "late");
        when(clock.instant()).thenReturn(DEADLINE);
        var next = holds.hold(LINH, SESSION, seat(2));
        assertThat(storedStatus(id)).isEqualTo("EXPIRED");
        assertThat(count("AVAILABLE")).isEqualTo(6);
        callback(gateway.result("late", attempt, id, new BigDecimal("330001.00"), Outcome.SUCCESS))
                .andExpect(status().isOk());
        summary(id, MINH).andExpect(jsonPath("$.tickets.length()").value(0))
                .andExpect(jsonPath("$.reviews[0].reason").value("HOLD_EXPIRED"));
        expiry.releaseOverdueBatch();
        assertThat(count("HELD")).isOne();
        assertThat(storedStatus(next.bookingId())).isEqualTo("PENDING_PAYMENT");
    }

    @Test
    void scheduledExpiryReleasesEveryItem() throws Exception {
        UUID id = hold(2, 3, 4, 5, 6, 7);
        when(clock.instant()).thenReturn(DEADLINE);
        expiry.releaseOverdueBatch();
        assertThat(count("AVAILABLE")).isEqualTo(8);
        assertThat(storedStatus(id)).isEqualTo("EXPIRED");
    }
}
