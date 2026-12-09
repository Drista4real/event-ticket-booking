package vn.eventbooking;

import java.util.Base64;
import java.util.UUID;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.ResultActions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ActiveProfiles(value = "demo", inheritProfiles = false)
@TestPropertySource(properties = "spring.flyway.enabled=true")
class StoppedEventCatalogTest extends AdminEventsFixture {
    private static final String LEGACY_EVENTS = "/api/v1/events";
    private static final String GONE = """
            {"code":"EVENT_SALES_STOPPED"}
            """;
    private static final byte[] PNG = Base64.getDecoder().decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3ioAAAAASUVORK5CYII=");

    @Test
    void hidesOnlyTheStoppedWorkshopAndRejectsAllStaleHoldsAndReads() throws Exception {
        String oldCover = uploadCover();
        mvc.perform(get(oldCover)).andExpect(status().isOk()).andExpect(content().bytes(PNG));
        mvc.perform(get(PUBLIC)).andExpect(jsonPath("$[*].eventId", hasItem(event)));
        read(LEGACY_EVENTS + "/" + event + "/sessions", "minh").andExpect(jsonPath("$.length()").value(2));
        mvc.perform(get(publicSeatPath(earlySession.toString()))).andExpect(jsonPath("$.seats.length()").value(20));

        stop(event, "admin", "Sự kiện trùng").andExpect(status().isCreated());
        mvc.perform(get(PUBLIC)).andExpect(status().isOk())
                .andExpect(jsonPath("$[*].eventId", not(hasItem(event))))
                .andExpect(jsonPath("$[*].eventId", hasItem(ansEvent)));
        read(LEGACY_EVENTS, "minh").andExpect(status().isOk())
                .andExpect(jsonPath("$[*].eventId", not(hasItem(event))))
                .andExpect(jsonPath("$[*].eventId", hasItem(ansEvent)));
        assertGone(catalog());
        assertGone(read(LEGACY_EVENTS + "/" + event + "/sessions", "minh"));

        for (UUID slot : new UUID[]{earlySession, lateSession}) {
            assertGone(mvc.perform(get(publicSeatPath(slot.toString()))));
            assertGone(read("/api/v1/sessions/" + slot + "/seats", "minh"));
            requestHold(slot, seat("A01"), "minh").andExpect(status().isConflict())
                    .andExpect(content().json(GONE, JsonCompareMode.STRICT));
            assertThat(bookingCount(slot)).isZero();
            read("/api/v1/demo/catalog/sessions/" + slot + "/seats", "minh").andExpect(status().isNotFound());
        }
        read("/api/v1/demo/catalog/events/" + event, "minh").andExpect(status().isNotFound());
        read("/api/v1/demo/catalog/events/" + demo, "minh").andExpect(status().isOk());
        mvc.perform(get(oldCover)).andExpect(status().isNotFound());

        UUID anSession = jdbc.queryForObject("SELECT id FROM booking_app.event_sessions WHERE event_id=?::uuid",
                UUID.class, ansEvent);
        UUID anSeat = jdbc.queryForObject("SELECT id FROM booking_app.seats WHERE venue_id=?::uuid AND seat_number='A01'",
                UUID.class, ansEvent);
        requestHold(anSession, anSeat, "minh").andExpect(status().isCreated());
        assertThat(bookingCount(anSession)).isOne();

        mvc.perform(patch(draftPath()).header("Authorization", bearer("mai")).contentType(MediaType.APPLICATION_JSON)
                .content("{\"description\":\"Buổi in tranh mới\"}")).andExpect(status().isOk());
        String newCover = uploadCover();
        assertThat(newCover).isNotEqualTo(oldCover);
        publish("mai").andExpect(status().isOk()).andExpect(jsonPath("$.state").value("PUBLISHED"));
        mvc.perform(get(newCover)).andExpect(status().isNotFound());
        assertGone(catalog());
        requestHold(earlySession, seat("A01"), "minh").andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EVENT_SALES_STOPPED"));
        assertThat(stopCount()).isOne();
        assertThat(bookingCount(earlySession)).isZero();
    }

    @Test
    void distinguishesAnOrdinaryClosedSessionAndAllowsTheLegacySessionWithoutAnEvent() throws Exception {
        jdbc.update("UPDATE booking_app.event_sessions SET sale_status='CLOSED' WHERE id=?", earlySession);
        requestHold(earlySession, seat("A01"), "minh").andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SESSION_CLOSED"));
        mvc.perform(get(publicSeatPath(earlySession.toString()))).andExpect(status().isOk())
                .andExpect(jsonPath("$.saleStatus").value("CLOSED"));
        when(clock.instant()).thenReturn(START);
        read("/api/v1/sessions/" + SESSION + "/seats", "minh").andExpect(status().isOk());
        requestHold(SESSION, SEAT, "minh").andExpect(status().isCreated());
        assertThat(stopCount()).isZero();
    }

    private String uploadCover() throws Exception {
        String body = mvc.perform(put(draftPath() + "/cover").header("Authorization", bearer("mai"))
                        .contentType(MediaType.IMAGE_PNG).content(PNG))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return PUBLIC + "/" + event + "/cover?v=" + JsonPath.read(body, "$.version");
    }

    private static void assertGone(ResultActions result) throws Exception {
        result.andExpect(status().isGone()).andExpect(content().json(GONE, JsonCompareMode.STRICT));
    }
}
