package vn.eventbooking;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.context.jdbc.SqlMergeMode;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import vn.eventbooking.booking.application.SeatHoldException;
import vn.eventbooking.booking.application.SeatHoldService;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.context.jdbc.SqlMergeMode.MergeMode.MERGE;

@SpringBootTest
@Testcontainers
@Sql(statements = "TRUNCATE booking_app.event_sessions, booking_app.seats, booking_app.bookings CASCADE")
@Sql({"/fixtures/a01.sql", "/fixtures/hold-inventory.sql"})
@SqlMergeMode(MERGE)
class SeatHoldServiceTest {
    private static final UUID EARLY = UUID.fromString("00000000-0000-0000-0000-000000000019");
    private static final UUID LATE = UUID.fromString("00000000-0000-0000-0000-000000000021");
    private static final UUID SEAT = UUID.fromString("00000000-0000-0000-0000-0000000000a1");
    private static final UUID CUSTOMER = UUID.randomUUID();
    private static final Instant NOW = Instant.parse("2026-12-01T11:00:00Z");
    private static final Instant DEADLINE = Instant.parse("2026-12-01T11:10:00Z");

    @Container
    static final PostgreSQLContainer postgres =
            new PostgreSQLContainer(System.getProperty("test.postgres.image", "postgres:18-alpine"));

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", postgres::getJdbcUrl);
        properties.add("spring.datasource.username", postgres::getUsername);
        properties.add("spring.datasource.password", postgres::getPassword);
        properties.add("spring.flyway.url", postgres::getJdbcUrl);
        properties.add("spring.flyway.user", postgres::getUsername);
        properties.add("spring.flyway.password", postgres::getPassword);
    }

    @TestConfiguration
    static class TestTime {
        @Bean
        @Primary
        Clock fixedClock() {
            return Clock.fixed(NOW, ZoneOffset.UTC);
        }
    }

    @Autowired SeatHoldService holds;
    @Autowired JdbcTemplate jdbc;

    @Test
    void holdsOneSeatWithItsOriginalPriceAndTenMinuteDeadline() {
        var receipt = holds.hold(CUSTOMER, EARLY, SEAT);
        assertThat(receipt.sessionId()).isEqualTo(EARLY);
        assertThat(receipt.seatId()).isEqualTo(SEAT);
        assertThat(receipt.seatNumber()).isEqualTo("A01");
        assertThat(receipt.status()).isEqualTo("PENDING_PAYMENT");
        assertThat(receipt.expiresAt()).isEqualTo(DEADLINE);

        jdbc.update("UPDATE booking_app.session_seats SET price = 160000 WHERE session_id = ?", EARLY);
        var saved = jdbc.queryForMap("""
                SELECT b.customer_id, b.status, b.held_at, b.expires_at, i.booked_price
                FROM booking_app.bookings b JOIN booking_app.booking_items i ON i.booking_id = b.id
                JOIN booking_app.session_seats s ON s.id = i.session_seat_id AND s.current_booking_id = b.id
                WHERE b.id = ? AND s.session_id = ? AND s.seat_id = ? AND s.status = 'HELD'
                """, receipt.bookingId(), EARLY, SEAT);
        assertThat(saved).containsEntry("customer_id", CUSTOMER).containsEntry("status", "PENDING_PAYMENT")
                .containsEntry("held_at", Timestamp.from(NOW)).containsEntry("expires_at", Timestamp.from(DEADLINE))
                .containsEntry("booked_price", new BigDecimal("150000.50"));
        assertBookingCounts(1);
    }

    @Test
    void closedSessionCreatesNoBooking() {
        jdbc.update("UPDATE booking_app.event_sessions SET sale_status = 'CLOSED' WHERE id = ?", EARLY);
        expectRejection(EARLY, SEAT, "SESSION_CLOSED");
        assertBookingCounts(0);
    }

    @Test
    void existingHoldKeepsItsOwner() {
        var original = holds.hold(UUID.randomUUID(), EARLY, SEAT);
        expectRejection(EARLY, SEAT, "SEAT_HELD");
        assertThat(owner(EARLY)).isEqualTo(original.bookingId());
        assertBookingCounts(1);
    }

    @Test
    @Sql("/fixtures/sold-early-seat.sql")
    void soldSeatStaysWithBuyerAndLaterSessionCanBeHeldIndependently() {
        UUID buyerBooking = owner(EARLY);
        expectRejection(EARLY, SEAT, "SEAT_SOLD");
        assertBookingCounts(1);
        var later = holds.hold(CUSTOMER, LATE, SEAT);
        assertThat(owner(LATE)).isEqualTo(later.bookingId());
        assertThat(owner(EARLY)).isEqualTo(buyerBooking);
        assertThat(jdbc.queryForObject("SELECT status FROM booking_app.session_seats WHERE session_id = ?",
                String.class, EARLY)).isEqualTo("SOLD");
        assertBookingCounts(2);
    }

    @Test
    void unknownSessionOrSeatCreatesNoBooking() {
        expectRejection(UUID.randomUUID(), SEAT, "SESSION_NOT_FOUND");
        expectRejection(EARLY, UUID.randomUUID(), "SEAT_NOT_FOUND");
        assertBookingCounts(0);
    }

    @Test
    void failedSeatUpdateRollsBackBookingAndItem() {
        jdbc.execute("ALTER TABLE booking_app.session_seats ADD CONSTRAINT test_hold_failure CHECK (status <> 'HELD')");
        try {
            assertThatThrownBy(() -> holds.hold(CUSTOMER, EARLY, SEAT))
                    .rootCause().hasMessageContaining("test_hold_failure");
            assertBookingCounts(0);
            assertThat(owner(EARLY)).isNull();
            assertThat(jdbc.queryForObject("SELECT status FROM booking_app.session_seats WHERE session_id = ?",
                    String.class, EARLY)).isEqualTo("AVAILABLE");
        } finally {
            jdbc.execute("ALTER TABLE booking_app.session_seats DROP CONSTRAINT test_hold_failure");
        }
    }

    private void expectRejection(UUID session, UUID seat, String reason) {
        assertThatThrownBy(() -> holds.hold(CUSTOMER, session, seat))
                .isInstanceOf(SeatHoldException.class).hasMessage(reason);
    }

    private UUID owner(UUID session) {
        return jdbc.queryForObject("SELECT current_booking_id FROM booking_app.session_seats WHERE session_id = ?",
                UUID.class, session);
    }

    private void assertBookingCounts(int expected) {
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.bookings", Integer.class)).isEqualTo(expected);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.booking_items", Integer.class)).isEqualTo(expected);
    }
}
