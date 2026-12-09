package vn.eventbooking;

import java.time.OffsetDateTime;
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
import static org.hamcrest.Matchers.nullValue;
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
    void catalogAdminAndBookingReadersUseTheNewestRevisionAcrossAllDecisionKinds() throws Exception {
        String cover = uploadCover();
        UUID booking = holds.hold(LAN, earlySession, seat("A02")).bookingId();
        String bookingPath = "/api/v1/bookings/" + booking;
        seedSaleDecision(event, 1, "STOP", admin, NOW, "Tạm dừng");
        assertGone(catalog());
        read(bookingPath, "lan").andExpect(jsonPath("$.eventSalesStopped").value(true));

        // The clock can be corrected between writes. Revision determines which decision is current.
        seedSaleDecision(event, 2, "REOPEN", admin, NOW.minusSeconds(1), "Tiếp tục nhận khách");
        mvc.perform(get(PUBLIC)).andExpect(jsonPath("$[*].eventId", hasItem(event)));
        catalog().andExpect(status().isOk()).andExpect(jsonPath("$.sessions.length()").value(2));
        mvc.perform(get(cover)).andExpect(status().isOk()).andExpect(content().bytes(PNG));
        read(LEGACY_EVENTS, "minh").andExpect(jsonPath("$[*].eventId", hasItem(event)));
        read(LEGACY_EVENTS + "/" + event + "/sessions", "minh").andExpect(status().isOk());
        read("/api/v1/sessions/" + earlySession + "/seats", "minh").andExpect(status().isOk());
        mvc.perform(get(publicSeatPath(earlySession.toString()))).andExpect(status().isOk());
        read(ADMIN_EVENTS + "?q=" + event, "admin").andExpect(jsonPath("$[0].saleStatus").value("OPEN"));
        read(ADMIN_EVENTS + "/" + event, "admin").andExpect(jsonPath("$.saleStatus").value("OPEN"))
                .andExpect(jsonPath("$.stop").value(nullValue()))
                .andExpect(jsonPath("$.sessions.length()").value(2))
                .andExpect(jsonPath("$.sessions[0].held").value(1));
        read(bookingPath, "lan").andExpect(jsonPath("$.eventSalesStopped").value(false));
        requestHold(earlySession, seat("A01"), "minh").andExpect(status().isCreated());

        seedSaleDecision(event, 3, "STOP", secondAdmin, NOW, "Dừng lần hai");
        assertGone(catalog());
        requestHold(earlySession, seat("A03"), "minh").andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EVENT_SALES_STOPPED"));
        read(ADMIN_EVENTS + "/" + event, "admin").andExpect(jsonPath("$.stop.reason").value("Dừng lần hai"));
        read(bookingPath, "lan").andExpect(jsonPath("$.eventSalesStopped").value(true));
    }

    @Test
    void reopeningRestoresOldLinksAndOnlyEligibleSessionsCanTakeHolds() throws Exception {
        UUID past = pastSession();
        UUID a01 = seat("A01");
        jdbc.update("UPDATE booking_app.event_sessions SET starts_at=?, sale_status='CLOSED' WHERE id=?",
                OffsetDateTime.parse("2027-01-20T11:45:00Z"), lateSession);
        String cover = uploadCover();
        stop(event, "admin", "Tạm dừng").andExpect(status().isCreated());
        stop(ansEvent, "admin", "Cần xác nhận").andExpect(status().isCreated());
        mvc.perform(get(PUBLIC)).andExpect(jsonPath("$").isEmpty());
        mvc.perform(get(cover)).andExpect(status().isNotFound());
        assertGone(mvc.perform(get(publicSeatPath(earlySession.toString()))));

        reopen(event, "admin", 1, "Đã sẵn sàng").andExpect(status().isCreated());
        mvc.perform(get(PUBLIC)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].eventId").value(event))
                .andExpect(jsonPath("$[0].nextStartsAt").value(EARLY));
        catalog().andExpect(status().isOk())
                .andExpect(jsonPath("$.sessions.length()").value(1))
                .andExpect(jsonPath("$.sessions[0].sessionId").value(earlySession.toString()))
                .andExpect(jsonPath("$.nextStartsAt").value(EARLY));
        mvc.perform(get(cover)).andExpect(status().isOk()).andExpect(content().bytes(PNG));
        read(LEGACY_EVENTS, "minh")
                .andExpect(jsonPath("$[*].eventId", hasItem(event)))
                .andExpect(jsonPath("$[*].eventId", not(hasItem(ansEvent))));
        read(LEGACY_EVENTS + "/" + event + "/sessions", "minh")
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].sessionId").value(earlySession.toString()));
        read("/api/v1/demo/catalog/events/" + event, "minh").andExpect(status().isNotFound());
        read("/api/v1/demo/catalog/events/" + demo, "minh").andExpect(status().isOk());
        assertGone(mvc.perform(get(PUBLIC + "/" + ansEvent)));

        for (UUID closed : new UUID[]{past, lateSession}) {
            mvc.perform(get(publicSeatPath(closed.toString()))).andExpect(status().isOk())
                    .andExpect(jsonPath("$.saleStatus").value("CLOSED")).andExpect(jsonPath("$.seats").isEmpty());
            read("/api/v1/sessions/" + closed + "/seats", "minh").andExpect(status().isOk())
                    .andExpect(jsonPath("$.saleStatus").value("CLOSED"));
            requestHold(closed, a01, "minh").andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("SESSION_CLOSED"));
            assertThat(bookingCount(closed)).isZero();
        }
        mvc.perform(get(publicSeatPath(earlySession.toString()))).andExpect(status().isOk())
                .andExpect(jsonPath("$.saleStatus").value("OPEN"));
        read("/api/v1/sessions/" + earlySession + "/seats", "minh").andExpect(status().isOk())
                .andExpect(jsonPath("$.saleStatus").value("OPEN"));
        requestHold(earlySession, a01, "minh").andExpect(status().isCreated())
                .andExpect(jsonPath("$.sessionId").value(earlySession.toString()));
        assertThat(bookingCount(earlySession)).isOne();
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
