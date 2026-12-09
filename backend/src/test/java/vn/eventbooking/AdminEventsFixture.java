package vn.eventbooking;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ActiveProfiles(value = "test", inheritProfiles = false)
@TestPropertySource(properties = "booking.expiry-cron=-")
abstract class AdminEventsFixture extends OrganizerPublishFixture {
    static final String ADMIN_EVENTS = "/api/v1/admin/events";
    static final String WORKSHOP = "Workshop làm gốm";
    static final Instant NOW = Instant.parse("2027-01-20T11:30:00Z");

    final UUID admin = UUID.randomUUID();
    final UUID secondAdmin = UUID.randomUUID();
    final UUID minh = UUID.randomUUID();
    final UUID legacy = UUID.randomUUID();
    final UUID demo = UUID.randomUUID();
    final UUID internal = UUID.randomUUID();
    UUID earlySession;
    UUID lateSession;
    String draft;
    String ansEvent;
    UUID mai;
    UUID an;

    @BeforeEach
    void publishedEventsAndAccounts() throws Exception {
        // The base fixture already resets sessions and orders before each test.
        jdbc.execute("TRUNCATE booking_app.event_sales_decisions, booking_app.admin_accounts");
        jdbc.update("DELETE FROM booking_app.events");
        when(clock.instant()).thenReturn(NOW);
        session("admin", admin);
        session("second-admin", secondAdmin);
        session("minh", minh);
        jdbc.update("INSERT INTO booking_app.admin_accounts (subject) VALUES (?), (?)", admin, secondAdmin);

        completeDetails();
        lateSession = UUID.fromString(slot(LATE, "12", "180000"));
        earlySession = UUID.fromString(slot(EARLY, "20", "150000"));
        publish("mai").andExpect(status().isOk());
        draft = newDraft("an");
        mai = ownerOf(event);
        an = ownerOf(draft);
        jdbc.update("UPDATE booking_app.organizer_accounts SET display_name='Mai' WHERE subject=?", mai);
        ansEvent = publishAnsWorkshop();
        jdbc.update("""
                INSERT INTO booking_app.events (id, name, visibility)
                VALUES (?, 'Danh mục cũ', 'PUBLIC'),
                       (?, ?, 'DEMO_ONLY'), (?, ?, 'INTERNAL')
                """, legacy, demo, WORKSHOP, internal, WORKSHOP);
    }

    UUID seat(String number) {
        return jdbc.queryForObject("SELECT id FROM booking_app.seats WHERE venue_id=? AND seat_number=?",
                UUID.class, UUID.fromString(event), number);
    }

    MockHttpServletRequestBuilder stopRequest(String id, String reason) {
        return post(ADMIN_EVENTS + "/{id}/stop-sales", id)
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"reason":"%s"}
                        """.formatted(reason));
    }

    ResultActions stop(String id, String token, String reason) throws Exception {
        return mvc.perform(stopRequest(id, reason).header("Authorization", bearer(token)));
    }

    MockHttpServletRequestBuilder reopenRequest(String id, String body) {
        return post(ADMIN_EVENTS + "/{id}/reopen-sales", id).contentType(MediaType.APPLICATION_JSON).content(body);
    }

    ResultActions reopen(String id, String token, long revision, String reason) throws Exception {
        return mvc.perform(reopenRequest(id, """
                {"reason":"%s","expectedRevision":%d}
                """.formatted(reason, revision)).header("Authorization", bearer(token)));
    }

    UUID pastSession() {
        UUID sessionId = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO booking_app.event_sessions (id, event_id, starts_at, sale_status)
                VALUES (?, ?, ?, 'OPEN')
                """, sessionId, UUID.fromString(event), OffsetDateTime.ofInstant(NOW.minusSeconds(5400), ZoneOffset.UTC));
        jdbc.update("""
                INSERT INTO booking_app.session_seats (id, session_id, seat_id, price)
                VALUES (gen_random_uuid(), ?, ?, 150000)
                """, sessionId, seat("A01"));
        return sessionId;
    }

    ResultActions requestHold(UUID sessionId, UUID seatId, String token) throws Exception {
        return mvc.perform(post("/api/v1/sessions/{id}/holds", sessionId)
                .header("Authorization", bearer(token)).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"seatId":"%s"}
                        """.formatted(seatId)));
    }

    int stopCount() {
        return jdbc.queryForObject(
                "SELECT count(*) FROM booking_app.event_sales_decisions WHERE kind='STOP'", Integer.class);
    }

    void seedSaleDecision(String eventId, long revision, String kind, UUID actor, Instant at, String reason) {
        jdbc.update("""
                INSERT INTO booking_app.event_sales_decisions (event_id, revision, kind, admin_subject, decided_at, reason)
                VALUES (?, ?, ?, ?, ?, ?)
                """, UUID.fromString(eventId), revision, kind, actor, OffsetDateTime.ofInstant(at, ZoneOffset.UTC), reason);
    }

    int bookingCount(UUID sessionId) {
        return jdbc.queryForObject("""
                SELECT count(*) FROM booking_app.booking_items i
                JOIN booking_app.session_seats s ON s.id=i.session_seat_id
                WHERE s.session_id=?
                """, Integer.class, sessionId);
    }

    private UUID ownerOf(String id) {
        return jdbc.queryForObject("SELECT owner_subject FROM booking_app.organizer_events WHERE id=?",
                UUID.class, UUID.fromString(id));
    }

    private String publishAnsWorkshop() throws Exception {
        String id = newDraft("an");
        String path = EVENTS + "/" + id;
        mvc.perform(patch(path).header("Authorization", bearer("an")).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"description":"Tự làm gốm","location":"Quận 5"}
                        """)).andExpect(status().isOk());
        mvc.perform(post(path + "/slots").header("Authorization", bearer("an")).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"startsAt":"%s","seatCount":4,"priceVnd":"160000"}
                        """.formatted(EARLY))).andExpect(status().isCreated());
        mvc.perform(post(path + "/publish").header("Authorization", bearer("an"))).andExpect(status().isOk());
        return id;
    }
}
