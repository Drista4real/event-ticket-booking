package vn.eventbooking;

import com.jayway.jsonpath.JsonPath;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

abstract class OrganizerPublishFixture extends OrganizerDraftContentFixture {
    static final String PUBLIC = "/api/v1/catalog/events";
    static final String EARLY = "2027-01-20T12:00:00Z";
    static final String LATE = "2027-01-20T14:00:00Z";

    ResultActions details(String body) throws Exception {
        return mvc.perform(patch(draftPath()).header("Authorization", bearer("mai"))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    void completeDetails() throws Exception {
        details("""
                {"description":"Tự làm một chiếc ly","location":"Quận 3"}
                """).andExpect(status().isOk());
    }

    String slot(String time, String count, String price) throws Exception {
        String data = """
                {"startsAt":%s,"seatCount":%s,"priceVnd":%s}
                """.formatted(time == null ? "null" : "\"" + time + "\"", count,
                price == null ? "null" : "\"" + price + "\"");
        var response = mvc.perform(post(draftPath() + "/slots").header("Authorization", bearer("mai"))
                        .contentType(MediaType.APPLICATION_JSON).content(data))
                .andExpect(status().isCreated()).andReturn().getResponse();
        return JsonPath.read(response.getContentAsString(), "$.id");
    }

    ResultActions publish(String user) throws Exception {
        return mvc.perform(post(draftPath() + "/publish").header("Authorization", bearer(user)));
    }

    ResultActions catalog() throws Exception {
        return mvc.perform(get(PUBLIC + "/" + event));
    }

    String draftPath() {
        return EVENTS + "/" + event;
    }

    String publicSeatPath(String slot) {
        return "/api/v1/catalog/sessions/" + slot + "/seats";
    }
}
