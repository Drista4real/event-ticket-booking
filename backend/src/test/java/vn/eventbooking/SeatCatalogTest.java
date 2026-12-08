package vn.eventbooking;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.test.web.servlet.client.RestTestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

class SeatCatalogTest extends EventCatalogFixture {
    private static final String PUBLIC_SEATS = "/api/v1/catalog/sessions/{id}/seats";

    @Test
    void ownerReadsBookingCreatedUnderV3AfterUpgrade() {
        assertThat(flyway.info().applied()).filteredOn(migration -> migration.getVersion() != null)
                .extracting(migration -> migration.getVersion().getVersion())
                .contains("4");
        fetch("/api/v1/bookings/10000000-0000-0000-0000-000000000001").expectStatus().isOk()
                .expectBody().jsonPath("$.status").isEqualTo("CONFIRMED")
                .jsonPath("$.seatNumber").isEqualTo("A01")
                .jsonPath("$.eventName").isEqualTo("Suất cũ")
                .jsonPath("$.startsAt").isEqualTo("2026-12-01T12:00:00Z")
                .jsonPath("$.bookedPrice").isEqualTo("150000.50")
                .jsonPath("$.currency").isEqualTo("VND")
                .jsonPath("$.serverNow").isEqualTo(NOW.toString());
    }

    private UUID session(String time) {
        return jdbc.queryForObject("SELECT id FROM booking_app.event_sessions WHERE starts_at=?::timestamptz",
                UUID.class, "2030-12-01 " + time + "+07");
    }

    private UUID seat(UUID session) {
        return jdbc.queryForObject("""
                SELECT ss.seat_id FROM booking_app.session_seats ss JOIN booking_app.seats p ON p.id=ss.seat_id
                WHERE ss.session_id=? AND p.seat_number='A01'
                """, UUID.class, session);
    }

    private RestTestClient.ResponseSpec hold(UUID session, UUID seat, String customer) {
        return client.post().uri("/api/v1/sessions/" + session + "/holds")
                .header("Authorization", "Bearer " + customer).contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("seatId", seat)).exchange();
    }

    @Test
    void closedAndStartedSessionsRejectDirectHolds() {
        for (var time : List.of("18:00", "17:00", "20:00")) {
            UUID show = session(time);
            hold(show, seat(show), CUSTOMER).expectStatus().isEqualTo(409).expectBody()
                    .jsonPath("$.code").isEqualTo("SESSION_CLOSED");
            fetch("/api/v1/sessions/" + show + "/seats").expectStatus().isOk().expectBody()
                    .jsonPath("$.saleStatus").isEqualTo("CLOSED");
        }
        fetch("/api/v1/sessions/" + UUID.randomUUID() + "/seats").expectStatus().isNotFound();
    }

    @Test
    void twoCustomersRaceForOneSeatAndOtherShowRemainsIndependent() throws Exception {
        jdbc.update("UPDATE booking_app.events SET visibility='PUBLIC' WHERE name='Concert'");
        String second = UUID.randomUUID().toString();
        when(decoder.decode(second)).thenReturn(Jwt.withTokenValue(second).header("alg", "ES256")
                .subject(second).expiresAt(NOW.plusSeconds(600)).build());
        UUID early = session("19:00");
        UUID late = session("21:00");
        UUID seat = seat(early);
        String path = "/api/v1/sessions/" + early + "/seats";
        client.get().uri(path).exchange().expectStatus().isUnauthorized();
        fetch(path).expectStatus().isOk().expectBody().jsonPath("$.sessionId").isEqualTo(early.toString())
                .jsonPath("$.saleStatus").isEqualTo("OPEN").jsonPath("$.serverNow").isEqualTo(NOW.toString())
                .jsonPath("$.seats[0].length()").isEqualTo(5)
                .jsonPath("$.seats[0].seatId").isEqualTo(seat.toString())
                .jsonPath("$.seats[0].seatNumber").isEqualTo("A01")
                .jsonPath("$.seats[0].price").isEqualTo("150000.50")
                .jsonPath("$.seats[0].currency").isEqualTo("VND")
                .jsonPath("$.seats[0].status").isEqualTo("AVAILABLE");
        var gate = new CyclicBarrier(2);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var requests = List.of(CUSTOMER, second).stream().map(customer -> pool.submit(() -> {
                gate.await(10, TimeUnit.SECONDS);
                return hold(early, seat, customer);
            })).toList();
            var first = requests.getFirst().get(15, TimeUnit.SECONDS);
            var other = requests.getLast().get(15, TimeUnit.SECONDS);
            boolean firstWon = first.returnResult().getStatus().value() == 201;
            var winner = firstWon ? first : other;
            var loser = firstWon ? other : first;
            String buyer = firstWon ? CUSTOMER : second;
            String rival = firstWon ? second : CUSTOMER;
            winner.expectStatus().isCreated();
            UUID bookingId = jdbc.queryForObject(
                    "SELECT current_booking_id FROM booking_app.session_seats WHERE session_id=? AND seat_id=?",
                    UUID.class, early, seat);
            jdbc.update("UPDATE booking_app.session_seats SET price=99999999999999999.99 WHERE session_id=? AND seat_id=?", early, seat);
            client.get().uri("/api/v1/bookings/" + bookingId).header("Authorization", "Bearer " + buyer)
                    .exchange().expectStatus().isOk().expectBody().jsonPath("$.bookedPrice").isEqualTo("150000.50")
                    .jsonPath("$.eventName").isEqualTo("Concert");
            client.get().uri("/api/v1/bookings/" + bookingId).header("Authorization", "Bearer " + rival)
                    .exchange().expectStatus().isNotFound();
            loser.expectStatus().isEqualTo(409).expectBody().jsonPath("$.code").isEqualTo("SEAT_HELD");
            assertThat(jdbc.queryForObject("""
                    SELECT count(*) FROM booking_app.bookings b JOIN booking_app.booking_items i ON i.booking_id=b.id
                    JOIN booking_app.session_seats s ON s.id=i.session_seat_id WHERE b.customer_id=? AND s.session_id=?
                    """, Integer.class, UUID.fromString(firstWon ? second : CUSTOMER), early)).isZero();
        }
        fetch(path).expectBody().jsonPath("$.seats[0].status").isEqualTo("HELD")
                .jsonPath("$.seats[0].price").isEqualTo("99999999999999999.99");
        client.get().uri(PUBLIC_SEATS, early).exchange().expectStatus().isOk().expectBody()
                .jsonPath("$.seats[0].status").isEqualTo("HELD")
                .jsonPath("$.seats[0].length()").isEqualTo(5);
        hold(late, seat, CUSTOMER).expectStatus().isCreated();
        when(clock.instant()).thenReturn(NOW.plusSeconds(600));
        fetch(path).expectBody().jsonPath("$.seats[0].status").isEqualTo("AVAILABLE");
        client.get().uri(PUBLIC_SEATS, early).exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.seats[0].status").isEqualTo("AVAILABLE");
        fetch("/api/v1/sessions/00000000-0000-0000-0000-000000000019/seats").expectBody()
                .jsonPath("$.seats[0].status").isEqualTo("SOLD");
    }

    @Test
    void publicSeatsAreScopedToPublicEventsAndClosedInventoryIsEmpty() {
        jdbc.update("UPDATE booking_app.events SET visibility='PUBLIC' WHERE name='Concert'");
        client.get().uri(PUBLIC_SEATS, session("21:00")).exchange().expectStatus().isOk().expectBody()
                .jsonPath("$.seats[0].seatNumber").isEqualTo("A01")
                .jsonPath("$.seats[1].seatNumber").isEqualTo("A02");
        for (String time : List.of("17:00", "18:00", "20:00")) {
            client.get().uri(PUBLIC_SEATS, session(time)).exchange().expectStatus().isOk().expectBody()
                    .jsonPath("$.saleStatus").isEqualTo("CLOSED").jsonPath("$.seats").isEmpty();
        }
        for (var id : List.of("41000000-0000-0000-0000-000000000001", "41000000-0000-0000-0000-000000000002",
                "00000000-0000-0000-0000-000000000019", UUID.randomUUID().toString())) {
            client.get().uri(PUBLIC_SEATS, id).exchange().expectStatus().isNotFound();
        }
        client.post().uri("/api/v1/sessions/{id}/holds", session("21:00")).contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("seatId", seat(session("21:00")))).exchange().expectStatus().isUnauthorized();
    }
}
