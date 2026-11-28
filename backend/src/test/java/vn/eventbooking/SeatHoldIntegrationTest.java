package vn.eventbooking;

import java.time.Clock;
import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.jdbc.Sql;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import vn.eventbooking.booking.application.SeatHoldService;

import static org.mockito.Mockito.when;

@SpringBootTest
@Testcontainers
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@Sql(statements = "TRUNCATE booking_app.event_sessions, booking_app.seats, booking_app.bookings CASCADE")
@Sql({"/fixtures/a01.sql", "/fixtures/hold-inventory.sql"})
abstract class SeatHoldIntegrationTest {
    static final UUID SESSION = UUID.fromString("00000000-0000-0000-0000-000000000019");
    static final UUID SEAT = UUID.fromString("00000000-0000-0000-0000-0000000000a1");
    static final Instant START = Instant.parse("2026-12-01T11:00:00Z");
    static final Instant DEADLINE = Instant.parse("2026-12-01T11:10:00Z");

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

    @Autowired SeatHoldService holds;
    @Autowired JdbcTemplate jdbc;
    @MockitoBean(name = "bookingClock") Clock clock;

    @BeforeEach
    void startAtSixPm() {
        when(clock.instant()).thenReturn(START);
    }

    String storedStatus(UUID bookingId) {
        return jdbc.queryForObject("SELECT status FROM booking_app.bookings WHERE id = ?", String.class, bookingId);
    }

    UUID owner() {
        return jdbc.queryForObject("SELECT current_booking_id FROM booking_app.session_seats WHERE session_id = ? AND seat_id = ?",
                UUID.class, SESSION, SEAT);
    }
}
