package vn.eventbooking;

import java.util.UUID;

import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Testcontainers
@Transactional
@Sql("/fixtures/a01.sql")
class SeatSchemaTest {
    private static final UUID EARLY_SESSION = UUID.fromString("00000000-0000-0000-0000-000000000019");
    private static final UUID LATE_SESSION = UUID.fromString("00000000-0000-0000-0000-000000000021");
    private static final UUID A01 = UUID.fromString("00000000-0000-0000-0000-0000000000a1");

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

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    EntityManager entityManager;

    @Test
    void samePhysicalSeatCanBeOfferedInTwoSessions() {
        offerSeat(EARLY_SESSION);
        offerSeat(LATE_SESSION);

        var sessions = entityManager.createQuery("""
                select s.sessionId from SessionSeat s
                where s.seatId = :seatId and s.status = 'AVAILABLE'
                """, UUID.class).setParameter("seatId", A01).getResultList();
        assertThat(sessions).containsExactlyInAnyOrder(EARLY_SESSION, LATE_SESSION);
    }

    @Test
    void duplicateSeatInOneSessionIsRejected() {
        offerSeat(EARLY_SESSION);

        assertThatThrownBy(() -> offerSeat(EARLY_SESSION))
                .isInstanceOf(DuplicateKeyException.class)
                .hasMessageContaining("uq_session_seats_session_seat");
    }

    private void offerSeat(UUID sessionId) {
        jdbc.update("""
                INSERT INTO booking_app.session_seats (id, session_id, seat_id, price)
                VALUES (?, ?, ?, ?)
                """, UUID.randomUUID(), sessionId, A01, 150000);
    }
}
