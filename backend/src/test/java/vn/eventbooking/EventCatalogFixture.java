package vn.eventbooking;

import java.time.Clock;
import java.time.Instant;

import javax.sql.DataSource;
import org.flywaydb.core.Flyway;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.client.RestTestClient;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

import static org.mockito.Mockito.when;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
abstract class EventCatalogFixture {
    static final String CUSTOMER = PaymentTestFixture.LINH.toString();
    static final Instant NOW = Instant.parse("2030-12-01T11:00:00Z");

    @Container
    static final PostgreSQLContainer postgres =
            new PostgreSQLContainer(System.getProperty("test.postgres.image", "postgres:18-alpine"));

    @DynamicPropertySource
    static void upgradeLegacyDatabase(DynamicPropertyRegistry properties) {
        var source = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        Flyway.configure().dataSource(source).schemas("booking_app").target("3").load().migrate();
        new ResourceDatabasePopulator(new ClassPathResource("fixtures/a01.sql"),
                new ClassPathResource("fixtures/hold-inventory.sql"),
                new ClassPathResource("fixtures/sold-early-seat.sql")).execute(source);
        Flyway.configure().dataSource(source).schemas("booking_app").target("4").load().migrate();
        new ResourceDatabasePopulator(new ClassPathResource("fixtures/event-catalog-v4.sql")).execute(source);
        properties.add("spring.datasource.url", postgres::getJdbcUrl);
        properties.add("spring.datasource.username", postgres::getUsername);
        properties.add("spring.datasource.password", postgres::getPassword);
        properties.add("spring.flyway.url", postgres::getJdbcUrl);
        properties.add("spring.flyway.user", postgres::getUsername);
        properties.add("spring.flyway.password", postgres::getPassword);
    }

    @BeforeAll
    static void catalogFixture(@Autowired DataSource source) {
        new ResourceDatabasePopulator(new ClassPathResource("fixtures/event-catalog.sql")).execute(source);
    }

    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;
    @Autowired Flyway flyway;
    @MockitoBean JwtDecoder decoder;
    @MockitoBean(name = "bookingClock") Clock clock;
    RestTestClient client;

    @BeforeEach
    void customerSession() {
        client = RestTestClient.bindToServer().baseUrl("http://127.0.0.1:" + port).build();
        when(clock.instant()).thenReturn(NOW);
        when(decoder.decode(CUSTOMER)).thenReturn(Jwt.withTokenValue(CUSTOMER).header("alg", "ES256")
                .subject(CUSTOMER).expiresAt(NOW.plusSeconds(600)).build());
    }

    RestTestClient.ResponseSpec fetch(String path) {
        return client.get().uri(path).header("Authorization", "Bearer " + CUSTOMER).exchange();
    }

}
