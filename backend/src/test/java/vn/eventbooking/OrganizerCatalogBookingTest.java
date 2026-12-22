package vn.eventbooking;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.UUID;

import javax.imageio.ImageIO;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class OrganizerCatalogBookingTest extends OrganizerPublishFixture {
    @Test
    void discoveryFieldsBelongToTheDraftAndAreLockedOnPublication() throws Exception {
        completeDetails();
        details("""
                {"category":"ART","city":" Cần  Thơ ","address":" 12 đường Đề Thám ","location":"Xưởng Mộc"}
                """).andExpect(status().isOk()).andExpect(jsonPath("$.city").value("Cần Thơ"));
        read(draftPath(), "mai").andExpect(jsonPath("$.category").value("ART"))
                .andExpect(jsonPath("$.address").value("12 đường Đề Thám"));
        mvc.perform(patch(draftPath()).header("Authorization", bearer("an"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"category\":\"MUSIC\"}"))
                .andExpect(status().isNotFound());
        catalog().andExpect(status().isNotFound());
        for (String invalid : new String[]{"{\"category\":\"UNKNOWN\"}", "{\"city\":123}",
                "{\"city\":\"" + "a".repeat(81) + "\"}", "{\"address\":\"" + "x".repeat(241) + "\"}"}) {
            details(invalid).andExpect(status().isBadRequest());
        }
        details("{\"address\":null}").andExpect(status().isOk()).andExpect(jsonPath("$.address").isEmpty());
        details("{\"address\":\"15 đường Đề Thám\"}").andExpect(status().isOk());
        slot(EARLY, "12", "180000");
        publish("mai").andExpect(status().isOk());
        for (String field : new String[]{"category", "city", "address"}) {
            details("{\"" + field + "\":null}").andExpect(status().isConflict());
        }
        mvc.perform(get(PUBLIC)).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].category").value("ART"))
                .andExpect(jsonPath("$[0].city").value("Cần Thơ"))
                .andExpect(jsonPath("$[0].location").value("Xưởng Mộc"))
                .andExpect(jsonPath("$[0].address").value("15 đường Đề Thám"))
                .andExpect(jsonPath("$[0].ownerSubject").doesNotExist());
        catalog().andExpect(jsonPath("$.category").value("ART"))
                .andExpect(jsonPath("$.city").value("Cần Thơ"))
                .andExpect(jsonPath("$.address").value("15 đường Đề Thám"));
    }

    @Test
    void lanBuysExactlyOneA01AndTheSecondTimeslotRemainsAvailable() throws Exception {
        completeDetails();
        String early = slot(EARLY, "20", "150000");
        String late = slot(LATE, "12", "180000");
        publish("mai").andExpect(status().isOk());

        mvc.perform(get("/api/v1/catalog/events")).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].location").value("Quận 3"))
                .andExpect(jsonPath("$[0].sessions.length()").value(2))
                .andExpect(jsonPath("$[0].sessions[0].sessionId").value(early))
                .andExpect(jsonPath("$[0].sessions[1].sessionId").value(late));

        catalog().andExpect(status().isOk()).andExpect(jsonPath("$.description").value("Tự làm một chiếc ly"))
                .andExpect(jsonPath("$.location").value("Quận 3"))
                .andExpect(jsonPath("$.priceFrom").value("150000.00"))
                .andExpect(jsonPath("$.sessions[0].sessionId").value(early))
                .andExpect(jsonPath("$.sessions[0].priceVnd").value("150000"))
                .andExpect(jsonPath("$.sessions[1].sessionId").value(late))
                .andExpect(jsonPath("$.sessions[1].priceVnd").value("180000"))
                .andExpect(jsonPath("$.imageUrl").value(nullValue()));
        String seat = seatFor(early, 20);
        assertThat(seatFor(late, 12)).isEqualTo(seat);

        String booking = buyA01(early, seat);

        read("/api/v1/bookings/" + booking + "/payment-summary", "lan").andExpect(status().isOk())
                .andExpect(jsonPath("$.bookingStatus").value("CONFIRMED"))
                .andExpect(jsonPath("$.tickets.length()").value(1))
                .andExpect(jsonPath("$.tickets[0].seatNumber").value("A01"))
                .andExpect(jsonPath("$.tickets[0].sessionId").value(early));
        read("/api/v1/bookings/" + booking + "/payment-summary", "an").andExpect(status().isNotFound());
        mvc.perform(get(publicSeatPath(early))).andExpect(jsonPath("$.seats[0].status").value("SOLD"));
        mvc.perform(get(publicSeatPath(late))).andExpect(jsonPath("$.seats[0].status").value("AVAILABLE"))
                .andExpect(jsonPath("$.seats[0].price").value("180000.00"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.tickets", Integer.class)).isOne();
    }

    @Test
    void largeSessionsKeepSeatNumbersInNumericOrder() throws Exception {
        completeDetails();
        String early = slot(EARLY, "101", "150000");
        publish("mai").andExpect(status().isOk());
        mvc.perform(get(publicSeatPath(early))).andExpect(status().isOk())
                .andExpect(jsonPath("$.seats.length()").value(101))
                .andExpect(jsonPath("$.seats[9].seatNumber").value("A10"))
                .andExpect(jsonPath("$.seats[98].seatNumber").value("A99"))
                .andExpect(jsonPath("$.seats[99].seatNumber").value("A100"))
                .andExpect(jsonPath("$.seats[100].seatNumber").value("A101"));
    }

    @Test
    void publishedIdentityAndScheduleAreLockedWhileDescriptionAndCoverRemainEditable() throws Exception {
        completeDetails();
        String early = slot(EARLY, "20", "150000");
        byte[] original = png(0xc69053);
        String first = upload(original);
        mvc.perform(get(PUBLIC + "/{id}/cover", event).param("v", first)).andExpect(status().isNotFound());
        publish("mai").andExpect(status().isOk());

        String initialCover = PUBLIC + "/" + event + "/cover?v=" + first;
        catalog().andExpect(jsonPath("$.imageUrl").value(initialCover));
        mvc.perform(get(PUBLIC + "/{id}/cover", event).param("v", first))
                .andExpect(status().isOk()).andExpect(content().contentType(MediaType.IMAGE_PNG))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(content().bytes(original));

        details("{\"name\":\"Tên mới\",\"description\":\"Không được ghi\"}").andExpect(status().isConflict());
        details("{\"location\":\"Quận 1\"}").andExpect(status().isConflict());
        for (String change : new String[]{"{\"startsAt\":\"" + LATE + "\"}", "{\"seatCount\":22}", "{\"priceVnd\":\"190000\"}"}) {
            mvc.perform(patch(draftPath() + "/slots/" + early).header("Authorization", bearer("mai"))
                            .contentType(MediaType.APPLICATION_JSON).content(change))
                    .andExpect(status().isConflict());
        }
        mvc.perform(delete(draftPath() + "/slots/" + early).header("Authorization", bearer("mai")))
                .andExpect(status().isConflict());
        catalog().andExpect(jsonPath("$.description").value("Tự làm một chiếc ly"))
                .andExpect(jsonPath("$.location").value("Quận 3"));

        String booking = buyA01(early, seatFor(early, 20));
        details("{\"description\":\"Giữ món gốm mang về\"}").andExpect(status().isOk());
        byte[] replacement = png(0xa91847);
        String second = upload(replacement);
        assertThat(second).isNotEqualTo(first);
        catalog().andExpect(jsonPath("$.description").value("Giữ món gốm mang về"))
                .andExpect(jsonPath("$.imageUrl").value(PUBLIC + "/" + event + "/cover?v=" + second))
                .andExpect(jsonPath("$.sessions[0].startsAt").value(EARLY))
                .andExpect(jsonPath("$.sessions[0].priceVnd").value("150000"));
        mvc.perform(get(PUBLIC + "/{id}/cover", event).param("v", first)).andExpect(status().isNotFound());
        mvc.perform(get(PUBLIC + "/{id}/cover", event).param("v", second))
                .andExpect(status().isOk()).andExpect(content().bytes(replacement));
        mvc.perform(get(PUBLIC + "/{id}/cover", event)).andExpect(status().isNotFound());
        read("/api/v1/bookings/" + booking + "/payment-summary", "lan")
                .andExpect(jsonPath("$.tickets.length()").value(1))
                .andExpect(jsonPath("$.tickets[0].seatNumber").value("A01"));
        read("/api/v1/bookings/" + booking, "lan").andExpect(jsonPath("$.bookedPrice").value("150000.00"));
    }

    @Test
    void publishingKeepsLegacyTicketsAndCatalogScopes() throws Exception {
        UUID legacy = UUID.randomUUID();
        UUID demo = UUID.randomUUID();
        UUID internal = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO booking_app.events (id, name, visibility, image_url) VALUES
                    (?, 'Lịch từ V5', 'PUBLIC', '/assets/old.png'),
                    (?, 'Lượt demo', 'DEMO_ONLY', NULL),
                    (?, 'Sự kiện riêng', 'INTERNAL', NULL)
                """, legacy, demo, internal);
        jdbc.update("UPDATE booking_app.event_sessions SET event_id=? WHERE id=?", legacy, SESSION);
        UUID sale = holds.hold(LAN, SESSION, SEAT).bookingId();
        String response = mvc.perform(post("/api/v1/bookings/{id}/payments", sale)
                        .header("Authorization", bearer("lan")).header("Idempotency-Key", "006-legacy"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String attempt = JsonPath.read(response, "$.attemptId");
        mvc.perform(post("/api/v1/bookings/{id}/payments/{attempt}/simulate", sale, attempt)
                .header("Authorization", bearer("lan"))).andExpect(status().isNoContent());

        completeDetails();
        slot(EARLY, "20", "150000");
        publish("mai").andExpect(status().isOk());
        read("/api/v1/bookings/" + sale + "/payment-summary", "lan")
                .andExpect(jsonPath("$.tickets.length()").value(1)).andExpect(jsonPath("$.tickets[0].seatNumber").value("A01"));
        mvc.perform(get(PUBLIC + "/" + legacy)).andExpect(status().isOk())
                .andExpect(jsonPath("$.imageUrl").value("/assets/old.png"))
                .andExpect(jsonPath("$.sessions[0].priceVnd").doesNotExist());
        mvc.perform(get(PUBLIC + "/" + internal)).andExpect(status().isNotFound());
        mvc.perform(get(PUBLIC + "/" + demo)).andExpect(status().isNotFound());
        read("/api/v1/demo/catalog/events/" + demo, "lan").andExpect(status().isOk());
        read("/api/v1/demo/catalog/events/" + event, "lan").andExpect(status().isNotFound());
        mvc.perform(get(PUBLIC)).andExpect(status().isOk()).andExpect(content().string(containsString(event)));
    }

    private String buyA01(String slot, String seat) throws Exception {
        String hold = mvc.perform(post("/api/v1/sessions/{sessionId}/holds", slot)
                        .header("Authorization", bearer("lan")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"seatId\":\"" + seat + "\",\"expectedPrice\":\"150000\"}"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.seatNumber").value("A01"))
                .andReturn().getResponse().getContentAsString();
        String booking = JsonPath.read(hold, "$.bookingId");
        String started = mvc.perform(post("/api/v1/bookings/{bookingId}/payments", booking)
                        .header("Authorization", bearer("lan")).header("Idempotency-Key", "006-purchase"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String attempt = JsonPath.read(started, "$.attemptId");
        for (int repeat = 0; repeat < 2; repeat++) {
            mvc.perform(post("/api/v1/bookings/{id}/payments/{attempt}/simulate", booking, attempt)
                    .header("Authorization", bearer("lan"))).andExpect(status().isNoContent());
        }
        return booking;
    }

    private String seatFor(String slot, int count) throws Exception {
        String body = mvc.perform(get(publicSeatPath(slot))).andExpect(status().isOk())
                .andExpect(jsonPath("$.seats.length()").value(count))
                .andExpect(jsonPath("$.seats[0].seatNumber").value("A01"))
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.seats[0].seatId");
    }

    private String upload(byte[] file) throws Exception {
        String json = mvc.perform(put(draftPath() + "/cover").header("Authorization", bearer("mai"))
                        .contentType(MediaType.IMAGE_PNG).content(file))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(json, "$.version");
    }

    private static byte[] png(int color) throws IOException {
        var image = new BufferedImage(3, 3, BufferedImage.TYPE_INT_RGB);
        image.setRGB(0, 0, color);
        var buffer = new ByteArrayOutputStream();
        assertThat(ImageIO.write(image, "png", buffer)).isTrue();
        return buffer.toByteArray();
    }
}
