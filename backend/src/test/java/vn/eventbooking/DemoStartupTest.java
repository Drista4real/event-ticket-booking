
package vn.eventbooking;

import java.io.IOException;
import java.net.InetAddress;
import java.net.Socket;
import java.net.SocketException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import javax.net.SocketFactory;

import org.flywaydb.core.Flyway;
import org.hibernate.tool.schema.spi.SchemaManagementException;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@Testcontainers
class DemoStartupTest {
    @Container
    static final PostgreSQLContainer postgres =
            new PostgreSQLContainer(System.getProperty("test.postgres.image", "postgres:18-alpine"));

    @BeforeAll
    static void migrateBeforeStartingDemo() {
        Flyway.configure()
                .dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())
                .schemas("booking_app")
                .load()
                .migrate();
    }

    @Test
    void demoStartsWhenFirstJdbcConnectionBreaks() throws Exception {
        BrokenPipeSocketFactory.attempts.set(0);
        String jdbcUrl = postgres.getJdbcUrl() + "&socketFactory=" + BrokenPipeSocketFactory.class.getName();

        try (var context = startDemo(jdbcUrl, "booking_app")) {
            assertThat(BrokenPipeSocketFactory.attempts.get()).isGreaterThanOrEqualTo(2);
            assertThat(context.getBean(JdbcTemplate.class).queryForObject(
                    "SELECT count(*) FROM booking_app.events", Integer.class)).isZero();
            int port = context.getEnvironment().getRequiredProperty("local.server.port", Integer.class);
            try (var client = HttpClient.newHttpClient()) {
                var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/healthz"))
                        .timeout(Duration.ofSeconds(5)).build();
                var response = client.send(request, HttpResponse.BodyHandlers.ofString());
                assertThat(response.statusCode()).isEqualTo(200);
                assertThat(response.body()).isEqualTo("{\"status\":\"UP\"}");
            }
        }
    }

    @Test
    void demoStillRejectsMissingSchema() {
        assertThatThrownBy(() -> startDemo(postgres.getJdbcUrl(), "missing_booking_app").close())
                .hasRootCauseInstanceOf(SchemaManagementException.class)
                .hasStackTraceContaining("Schema validation: missing table");
    }

    private ConfigurableApplicationContext startDemo(String jdbcUrl, String schema) {
        return new SpringApplicationBuilder(EventBookingApplication.class)
                .profiles("demo")
                .run("--server.address=127.0.0.1", "--server.port=0",
                        "--spring.datasource.url=" + jdbcUrl,
                        "--spring.datasource.username=" + postgres.getUsername(),
                        "--spring.datasource.password=" + postgres.getPassword(),
                        "--booking.mock-gateway.secret=" + UUID.randomUUID(),
                        "--spring.jpa.properties.hibernate.default_schema=" + schema);
    }

    public static final class BrokenPipeSocketFactory extends SocketFactory {
        private static final AtomicInteger attempts = new AtomicInteger();
        private final SocketFactory delegate = SocketFactory.getDefault();

        @Override
        public Socket createSocket() throws IOException {
            if (attempts.getAndIncrement() == 0) {
                throw new SocketException("Broken pipe");
            }
            return delegate.createSocket();
        }

        @Override
        public Socket createSocket(String host, int port) throws IOException {
            return delegate.createSocket(host, port);
        }

        @Override
        public Socket createSocket(String host, int port, InetAddress localAddress, int localPort) throws IOException {
            return delegate.createSocket(host, port, localAddress, localPort);
        }

        @Override
        public Socket createSocket(InetAddress address, int port) throws IOException {
            return delegate.createSocket(address, port);
        }

        @Override
        public Socket createSocket(InetAddress address, int port, InetAddress localAddress, int localPort)
                throws IOException {
            return delegate.createSocket(address, port, localAddress, localPort);
        }
    }
}
