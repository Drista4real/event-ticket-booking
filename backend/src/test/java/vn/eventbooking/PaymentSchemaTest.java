package vn.eventbooking;

import java.math.BigDecimal;
import java.util.UUID;
import java.sql.SQLException;
import javax.sql.DataSource;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@Testcontainers
class PaymentSchemaTest {
    @Container
    static final PostgreSQLContainer postgres =
            new PostgreSQLContainer(System.getProperty("test.postgres.image", "postgres:18-alpine"));
    private DataSource source;
    private JdbcTemplate db;
    private static final UUID BOOKING = UUID.fromString("10000000-0000-0000-0000-000000000001");

    @BeforeEach
    void emptyDatabase() {
        String name = "payment_" + UUID.randomUUID().toString().replace("-", "");
        var admin = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        new JdbcTemplate(admin).execute("CREATE DATABASE " + name);
        source = new DriverManagerDataSource("jdbc:postgresql://" + postgres.getHost() + ":" +
                postgres.getMappedPort(5432) + "/" + name, postgres.getUsername(), postgres.getPassword());
        db = new JdbcTemplate(source);
    }

    private Flyway flyway(String target) {
        return Flyway.configure().dataSource(source).schemas("booking_app").target(target).load();
    }

    private void seed() {
        new ResourceDatabasePopulator(new ClassPathResource("fixtures/a01.sql"),
                new ClassPathResource("fixtures/hold-inventory.sql"),
                new ClassPathResource("fixtures/sold-early-seat.sql")).execute(source);
    }

    @Test
    void upgradesExistingBookingWithoutSynthesizingPaymentHistory() {
        flyway("1").migrate();
        seed();
        var migrations = flyway("latest");
        migrations.migrate();
        migrations.validate();
        assertThat(migrations.info().applied()).filteredOn(migration -> migration.getVersion() != null)
                .extracting(migration -> migration.getVersion().getVersion())
                .contains("2", "3", "4");
        assertThat(db.queryForObject("SELECT booked_price FROM booking_app.booking_items", BigDecimal.class))
                .isEqualByComparingTo(PaymentTestFixture.BOOKED_PRICE);
        assertThat(db.queryForObject("SELECT customer_id FROM booking_app.bookings WHERE status='CONFIRMED'", UUID.class))
                .isEqualTo(PaymentTestFixture.LINH);
        for (String table : new String[]{"payment_attempts", "payment_receipts", "tickets", "payment_reviews"}) {
            assertThat(db.queryForObject("SELECT count(*) FROM booking_app." + table, Integer.class)).isZero();
        }
    }

    @Test
    void installsOnEmptyDatabaseAndEnforcesPaymentIdentities() throws Exception {
        flyway("latest").migrate();
        seed();
        String attempt = """
                INSERT INTO booking_app.payment_attempts (booking_id, request_key, amount, currency, status)
                VALUES (?, ?, 150000.50, 'VND', ?)
                """;
        assertUniqueAcrossTransactions(attempt, new Object[]{BOOKING, "first", "FAILED"},
                new Object[]{BOOKING, "first", "FAILED"});
        assertUniqueAcrossTransactions(attempt, new Object[]{BOOKING, "retry", "PENDING"},
                new Object[]{BOOKING, "next", "PENDING"});
        UUID id = db.queryForObject("SELECT id FROM booking_app.payment_attempts WHERE status='PENDING'", UUID.class);
        String receipt = """
                INSERT INTO booking_app.payment_receipts
                (reference, attempt_id, reported_attempt, reported_booking, outcome, amount, currency, gateway_at, applied_booking_id)
                VALUES (?, ?, ?, ?, 'SUCCESS', 150000.50, 'VND', now(), ?)
                """;
        assertUniqueAcrossTransactions(receipt, new Object[]{"tx0", id, id.toString(), BOOKING.toString(), null},
                new Object[]{"tx0", id, id.toString(), BOOKING.toString(), null});
        assertUniqueAcrossTransactions(receipt, new Object[]{"tx1", id, id.toString(), BOOKING.toString(), BOOKING},
                new Object[]{"tx2", id, id.toString(), BOOKING.toString(), BOOKING});
        db.update(receipt, "tx2", id, id.toString(), BOOKING.toString(), null);
        String review = """
                INSERT INTO booking_app.payment_reviews(reference, reason, evidence)
                VALUES ('tx2', 'EXTRA_PAYMENT', CAST(? AS jsonb))
                """;
        db.update(review, "{\"a\":1,\"b\":2}");
        assertThatThrownBy(() -> db.update(review, "{\"b\":2, \"a\":1}")).isInstanceOf(DuplicateKeyException.class);
    }

    @Test
    void twoTransactionsCannotIssueTwoTicketsForOneSessionSeat() throws Exception {
        flyway("latest").migrate();
        seed();
        UUID seat = db.queryForObject("SELECT session_seat_id FROM booking_app.booking_items", UUID.class);
        UUID second = UUID.randomUUID();
        db.update("INSERT INTO booking_app.bookings SELECT ?, ?, status, held_at, expires_at FROM booking_app.bookings WHERE id=?",
                second, PaymentTestFixture.MINH, BOOKING);
        db.update("INSERT INTO booking_app.booking_items VALUES (gen_random_uuid(), ?, ?, 150000.50)", second, seat);
        String insert = "INSERT INTO booking_app.tickets(booking_id, session_seat_id) VALUES (?, ?)";
        assertUniqueAcrossTransactions(insert, new Object[]{BOOKING, seat}, new Object[]{second, seat});
        assertThat(db.queryForObject("SELECT booking_id FROM booking_app.tickets", UUID.class)).isEqualTo(BOOKING);
    }

    @Test
    void reviewerCanReadOnlyTheReconciliationView() throws SQLException {
        flyway("latest").migrate();
        try (var connection = source.getConnection(); var query = connection.createStatement()) {
            query.execute("CREATE ROLE payment_review_test NOLOGIN");
            query.execute("GRANT USAGE ON SCHEMA booking_app TO payment_review_test");
            query.execute("GRANT SELECT ON booking_app.payment_reconciliation TO payment_review_test");
            query.execute("SET ROLE payment_review_test");
            try (var result = query.executeQuery("SELECT count(*) FROM booking_app.payment_reconciliation")) {
                assertThat(result.next()).isTrue();
                assertThat(result.getInt(1)).isZero();
            }
            for (String forbidden : new String[]{
                    "SELECT * FROM booking_app.payment_receipts",
                    "DELETE FROM booking_app.payment_reviews",
                    "UPDATE booking_app.bookings SET status='CONFIRMED'"}) {
                assertThatThrownBy(() -> query.execute(forbidden)).isInstanceOfSatisfying(SQLException.class,
                        error -> assertThat(error.getSQLState()).isEqualTo("42501"));
            }
            try (var rights = query.executeQuery("""
                    SELECT has_table_privilege(current_user, 'booking_app.payment_reconciliation', 'INSERT')
                        OR has_table_privilege(current_user, 'booking_app.payment_reconciliation', 'UPDATE')
                        OR has_table_privilege(current_user, 'booking_app.payment_reconciliation', 'DELETE')
                    """)) {
                assertThat(rights.next()).isTrue();
                assertThat(rights.getBoolean(1)).isFalse();
            }
        }
    }

    // While the first write is uncommitted, the competing writer must wait on the unique key.
    private void assertUniqueAcrossTransactions(String sql, Object[] first, Object[] competing) throws SQLException {
        try (var owner = source.getConnection(); var rival = source.getConnection();
             var write = owner.prepareStatement(sql); var conflict = rival.prepareStatement(sql);
             var timeout = rival.createStatement()) {
            owner.setAutoCommit(false);
            timeout.execute("SET lock_timeout = '250ms'");
            for (int i = 0; i < first.length; i++) {
                write.setObject(i + 1, first[i]);
                conflict.setObject(i + 1, competing[i]);
            }
            write.executeUpdate();
            assertThatThrownBy(conflict::executeUpdate).isInstanceOfSatisfying(SQLException.class,
                    error -> assertThat(error.getSQLState()).isEqualTo("55P03"));
            owner.commit();
            assertThatThrownBy(conflict::executeUpdate).isInstanceOfSatisfying(SQLException.class,
                    error -> assertThat(error.getSQLState()).isEqualTo("23505"));
        }
    }
}
