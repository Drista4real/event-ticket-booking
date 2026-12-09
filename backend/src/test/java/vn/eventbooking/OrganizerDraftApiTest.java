package vn.eventbooking;

import java.time.Instant;
import java.util.UUID;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@AutoConfigureMockMvc
class OrganizerDraftApiTest extends SeatHoldIntegrationTest {
    private static final String API = "/api/v1/organizer/events";
    private static final String CAPABILITIES = "/api/v1/me/capabilities";
    private static final UUID MAI = UUID.fromString("11000000-0000-0000-0000-000000000001");
    private static final UUID AN = UUID.fromString("11000000-0000-0000-0000-000000000002");
    private static final UUID LAN = UUID.fromString("11000000-0000-0000-0000-000000000003");
    private static final String NAME = """
            {"name":"  Workshop làm gốm  "}
            """;

    @Autowired MockMvc mvc;
    @MockitoBean JwtDecoder decoder;

    @BeforeEach
    void users() {
        session("mai", MAI);
        session("mai-new-session", MAI);
        session("an", AN);
        session("lan", LAN);
        when(decoder.decode("expired")).thenThrow(new BadJwtException("Jwt expired"));
    }

    @Test
    void deniesOrganizerRoutesToGuestsAndExpiredSessions() throws Exception {
        mvc.perform(get(CAPABILITIES)).andExpect(status().isUnauthorized());
        mvc.perform(get(API)).andExpect(status().isUnauthorized());
        create("expired", NAME).andExpect(status().isUnauthorized());
    }

    @Test
    void reportsCustomerCapabilityAsFalse() throws Exception {
        fetch(CAPABILITIES, "lan").andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(jsonPath("$.canOrganize").value(false));
    }

    @Test
    void grantsCapabilityOnlyToProvisionedAccounts() throws Exception {
        provisionOrganizers();
        fetch(CAPABILITIES, "mai").andExpect(status().isOk()).andExpect(jsonPath("$.canOrganize").value(true));
        fetch(API, "lan").andExpect(status().isForbidden());
        create("lan", NAME).andExpect(status().isForbidden());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.organizer_events", Integer.class)).isZero();
    }

    @Test
    void maiCanCreateEditAndReopenHerDraftAfterSigningInAgain() throws Exception {
        provisionOrganizers();
        String event = newDraft("mai");
        update(event, "mai", """
                {"description":"Tự làm một chiếc ly","location":"Quận 3"}
                """).andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Workshop làm gốm"))
                .andExpect(jsonPath("$.description").value("Tự làm một chiếc ly"));

        fetch(API, "mai-new-session").andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(event))
                .andExpect(jsonPath("$[0].state").value("DRAFT"));
        fetch(API + "/" + event, "mai-new-session").andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(jsonPath("$.location").value("Quận 3"));
        update(event, "mai-new-session", """
                {"location":null,"name":"Workshop chiều thứ bảy"}
                """).andExpect(status().isOk())
                .andExpect(jsonPath("$.description").value("Tự làm một chiếc ly"))
                .andExpect(jsonPath("$.location").value(org.hamcrest.Matchers.nullValue()));
        fetch(API + "/" + event, "mai").andExpect(jsonPath("$.name").value("Workshop chiều thứ bảy"));
    }

    @Test
    void anCannotListReadOrChangeMaisDraftAndLanHasNoManagementAccess() throws Exception {
        provisionOrganizers();
        String event = newDraft("mai");
        fetch(API + "?ownerSubject=" + MAI, "an").andExpect(status().isOk()).andExpect(content().json("[]"));
        String absent = fetch(API + "/" + UUID.randomUUID(), "an").andExpect(status().isNotFound())
                .andReturn().getResponse().getContentAsString();
        fetch(API + "/" + event, "an").andExpect(status().isNotFound()).andExpect(content().string(absent));
        update(event, "an", """
                {"name":"Tên An nhập"}
                """).andExpect(status().isNotFound());
        fetch(API + "/" + event, "lan").andExpect(status().isForbidden());
        update(event, "lan", NAME).andExpect(status().isForbidden());
        fetch(API + "/" + event, "mai").andExpect(jsonPath("$.name").value("Workshop làm gốm"));
    }

    @Test
    void rejectsInvalidNamesAndOwnerOrStateFieldsWithoutWriting() throws Exception {
        provisionOrganizers();
        for (String body : new String[]{"{}", "{\"name\":\"   \"}", "{\"name\":12}",
                "{\"name\":\"Workshop\",\"ownerSubject\":\"" + AN + "\"}"}) {
            create("mai", body).andExpect(status().isBadRequest());
        }
        String event = newDraft("mai");
        for (String body : new String[]{"{\"name\":null}", "{\"description\":true}",
                "{\"name\":\"Tên thử\",\"state\":\"PUBLISHED\"}", "{\"ownerSubject\":\"" + AN + "\"}"}) {
            update(event, "mai", body).andExpect(status().isBadRequest());
        }
        fetch(API + "/" + event, "mai").andExpect(jsonPath("$.name").value("Workshop làm gốm"))
                .andExpect(jsonPath("$.state").value("DRAFT"));
    }

    @Test
    void draftIsAbsentFromOldAndPublicCustomerCatalogs() throws Exception {
        provisionOrganizers();
        String event = newDraft("mai");
        mvc.perform(get("/api/v1/catalog/events/" + event)).andExpect(status().isNotFound());
        fetch("/api/v1/events/" + event + "/sessions", "lan").andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.events WHERE id=?", Integer.class,
                UUID.fromString(event))).isZero();
    }

    private void provisionOrganizers() {
        jdbc.update("DELETE FROM booking_app.organizer_events");
        jdbc.update("INSERT INTO booking_app.organizer_accounts (subject) VALUES (?), (?) ON CONFLICT DO NOTHING",
                MAI, AN);
    }

    private String newDraft(String token) throws Exception {
        String body = create(token, NAME).andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Workshop làm gốm"))
                .andExpect(jsonPath("$.state").value("DRAFT"))
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.id");
    }

    private void session(String token, UUID subject) {
        when(decoder.decode(token)).thenReturn(Jwt.withTokenValue(token).header("alg", "ES256")
                .subject(subject.toString()).expiresAt(Instant.now().plusSeconds(600)).build());
    }

    private ResultActions fetch(String path, String token) throws Exception {
        return mvc.perform(get(path).header("Authorization", "Bearer " + token));
    }

    private ResultActions create(String token, String body) throws Exception {
        return mvc.perform(post(API).header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private ResultActions update(String event, String token, String body) throws Exception {
        return mvc.perform(patch(API + "/{id}", event).header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }
}
