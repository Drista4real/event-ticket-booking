package vn.eventbooking;

import java.time.Instant;
import java.util.UUID;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@AutoConfigureMockMvc
@ActiveProfiles("demo")
@TestPropertySource(properties = "spring.flyway.enabled=true")
abstract class OrganizerDraftContentFixture extends SeatHoldIntegrationTest {
    static final String EVENTS = "/api/v1/organizer/events";
    private static final UUID MAI = UUID.fromString("31000000-0000-0000-0000-000000000001");
    private static final UUID AN = UUID.fromString("31000000-0000-0000-0000-000000000002");
    private static final UUID LAN = UUID.fromString("31000000-0000-0000-0000-000000000003");

    @Autowired MockMvc mvc;
    @MockitoBean JwtDecoder decoder;
    String event;

    @DynamicPropertySource
    static void configureDemoGateway(DynamicPropertyRegistry properties) {
        PaymentHttpTest.gatewayConfig(properties);
    }

    @BeforeEach
    void createDraft() throws Exception {
        jdbc.execute("TRUNCATE booking_app.organizer_accounts CASCADE");
        jdbc.update("INSERT INTO booking_app.organizer_accounts (subject) VALUES (?), (?)", MAI, AN);
        session("mai", MAI);
        session("an", AN);
        session("lan", LAN);
        event = newDraft("mai");
    }

    String newDraft(String token) throws Exception {
        String json = mvc.perform(post(EVENTS).header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Workshop làm gốm\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(json, "$.id");
    }

    ResultActions read(String uri, String token) throws Exception {
        return mvc.perform(get(uri).header("Authorization", bearer(token)));
    }

    static String bearer(String token) {
        return "Bearer " + token;
    }

    private void session(String token, UUID subject) {
        when(decoder.decode(token)).thenReturn(Jwt.withTokenValue(token).header("alg", "ES256")
                .subject(subject.toString()).expiresAt(Instant.now().plusSeconds(600)).build());
    }
}
