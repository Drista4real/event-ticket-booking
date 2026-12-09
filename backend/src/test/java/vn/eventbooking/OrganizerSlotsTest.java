package vn.eventbooking;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class OrganizerSlotsTest extends OrganizerDraftContentFixture {
    @Test
    void savesAndReloadsEachTimeslotIndependently() throws Exception {
        String early = createSlot(event, "mai", """
                {"startsAt":"2027-01-20T19:00:00+07:00","seatCount":20,"priceVnd":"150000"}
                """);
        String late = createSlot(event, "mai", """
                {"startsAt":"2027-01-20T21:00:00+07:00","seatCount":10,"priceVnd":"180000"}
                """);
        String temporary = createSlot(event, "mai", """
                {"startsAt":"2027-01-20T22:00:00+07:00"}
                """);
        update(event, late, "mai", "{\"seatCount\":12}").andExpect(status().isOk())
                .andExpect(jsonPath("$.priceVnd").value("180000"));
        remove(event, temporary, "mai").andExpect(status().isNoContent());

        read(EVENTS + "/" + event, "mai").andExpect(status().isOk())
                .andExpect(jsonPath("$.slots.length()").value(2))
                .andExpect(jsonPath("$.slots[0].id").value(early))
                .andExpect(jsonPath("$.slots[0].startsAt").value("2027-01-20T12:00:00Z"))
                .andExpect(jsonPath("$.slots[0].seatCount").value(20))
                .andExpect(jsonPath("$.slots[0].priceVnd").value("150000"))
                .andExpect(jsonPath("$.slots[1].id").value(late))
                .andExpect(jsonPath("$.slots[1].startsAt").value("2027-01-20T14:00:00Z"))
                .andExpect(jsonPath("$.slots[1].seatCount").value(12))
                .andExpect(jsonPath("$.slots[1].priceVnd").value("180000"));
        update(event, temporary, "mai", "{\"seatCount\":15}").andExpect(status().isNotFound());
    }

    @Test
    void allowsMissingDraftFieldsAndPreservesAllSeventeenPriceDigits() throws Exception {
        String id = createSlot(event, "mai", "{}");
        read(EVENTS + "/" + event, "mai").andExpect(jsonPath("$.slots[0].startsAt").value(nullValue()))
                .andExpect(jsonPath("$.slots[0].seatCount").value(nullValue()))
                .andExpect(jsonPath("$.slots[0].priceVnd").value(nullValue()));
        update(event, id, "mai", "{\"priceVnd\":\"99999999999999999\",\"seatCount\":12}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.priceVnd").value("99999999999999999"));
        update(event, id, "mai", "{\"seatCount\":null}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.seatCount").value(nullValue()))
                .andExpect(jsonPath("$.priceVnd").value("99999999999999999"));
    }

    @Test
    void rejectsFractionalOrOutOfRangePricesAndIncorrectFieldTypes() throws Exception {
        String id = createSlot(event, "mai", "{\"seatCount\":20,\"priceVnd\":\"150000\"}");
        for (String value : new String[]{"\"150000.50\"", "150000", "\"100000000000000000\""}) {
            update(event, id, "mai", "{\"priceVnd\":" + value + ",\"seatCount\":21}")
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("priceVnd"));
        }
        for (String value : new String[]{"1.5", "\"20\"", "2147483648"}) {
            update(event, id, "mai", "{\"seatCount\":" + value + "}")
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("seatCount"));
        }
        update(event, id, "mai", "{\"startsAt\":\"2027-01-20T19:00:00\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("startsAt"));
        create(event, "mai", "{\"id\":\"10100000-0000-0000-0000-000000000001\"}").andExpect(status().isBadRequest());
        read(EVENTS + "/" + event, "mai").andExpect(jsonPath("$.slots.length()").value(1))
                .andExpect(jsonPath("$.slots[0].seatCount").value(20))
                .andExpect(jsonPath("$.slots[0].priceVnd").value("150000"));
    }

    @Test
    void rejectsChangingASlotThroughTheWrongEventOrAccount() throws Exception {
        String id = createSlot(event, "mai", "{\"seatCount\":20}");
        String ansEvent = newDraft("an");
        create(event, "an", "{}").andExpect(status().isNotFound());
        create(event, "lan", "{}").andExpect(status().isForbidden());
        update(event, id, "an", "{\"seatCount\":12}").andExpect(status().isNotFound());
        update(ansEvent, id, "an", "{\"seatCount\":12}").andExpect(status().isNotFound());
        remove(ansEvent, id, "an").andExpect(status().isNotFound());
        remove(event, id, "lan").andExpect(status().isForbidden());
        read(EVENTS + "/" + event, "mai").andExpect(jsonPath("$.slots[0].seatCount").value(20));
    }

    @Test
    void refusesSlotChangesOnceEventIsPublished() throws Exception {
        String id = createSlot(event, "mai", "{\"seatCount\":20}");
        jdbc.update("""
                UPDATE booking_app.organizer_events SET state='PUBLISHED', description='Làm gốm', location='Quận 3'
                WHERE id=?::uuid
                """, event);
        create(event, "mai", "{}").andExpect(status().isConflict());
        update(event, id, "mai", "{\"seatCount\":12}").andExpect(status().isConflict());
        remove(event, id, "mai").andExpect(status().isConflict());
        read(EVENTS + "/" + event, "mai").andExpect(jsonPath("$.slots[0].seatCount").value(20));
    }

    @Test
    void draftSlotsAreAbsentFromCustomerCatalogsAndCannotBeHeld() throws Exception {
        String slot = createSlot(event, "mai", """
                {"startsAt":"2027-01-20T19:00:00+07:00","seatCount":20,"priceVnd":"150000"}
                """);
        mvc.perform(get("/api/v1/catalog/events/{id}", event)).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/catalog/sessions/{id}/seats", slot)).andExpect(status().isNotFound());
        read("/api/v1/events/" + event + "/sessions", "lan").andExpect(status().isNotFound());
        read("/api/v1/sessions/" + slot + "/seats", "lan").andExpect(status().isNotFound());
        read("/api/v1/demo/catalog/events/" + event, "lan").andExpect(status().isNotFound());
        read("/api/v1/demo/catalog/sessions/" + slot + "/seats", "lan").andExpect(status().isNotFound());
        mvc.perform(post("/api/v1/sessions/{id}/holds", slot).header("Authorization", bearer("lan"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"seatId\":\"" + SEAT + "\"}"))
                .andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.bookings", Integer.class)).isZero();
    }

    private String createSlot(String parent, String token, String body) throws Exception {
        String json = create(parent, token, body).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(json, "$.id");
    }

    private ResultActions create(String parent, String token, String body) throws Exception {
        return mvc.perform(post(EVENTS + "/{event}/slots", parent).header("Authorization", bearer(token))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private ResultActions update(String parent, String slot, String token, String body) throws Exception {
        return mvc.perform(patch(EVENTS + "/{event}/slots/{slot}", parent, slot).header("Authorization", bearer(token))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private ResultActions remove(String parent, String slot, String token) throws Exception {
        return mvc.perform(delete(EVENTS + "/{event}/slots/{slot}", parent, slot).header("Authorization", bearer(token)));
    }
}
