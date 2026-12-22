package vn.eventbooking;

import java.util.Base64;
import java.util.List;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AdminCoverTest extends AdminEventsFixture {
    private static final byte[] PNG = Base64.getDecoder().decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3ioAAAAASUVORK5CYII=");

    private String path(Object id) {
        return ADMIN_EVENTS + "/" + id + "/cover";
    }

    private String save(Object id, String version) throws Exception {
        var response = mvc.perform(put(path(id)).header("Authorization", bearer("admin"))
                        .header("If-Match", "\"" + version + "\"").contentType(MediaType.IMAGE_PNG).content(PNG))
                .andExpect(status().isOk()).andReturn().getResponse();
        return JsonPath.read(response.getContentAsString(), "$.version");
    }

    @Test
    void rejectsGuestsNonAdminsAndNonCatalogEvents() throws Exception {
        mvc.perform(put(path(event)).content(PNG)).andExpect(status().isUnauthorized());
        mvc.perform(delete(path(event))).andExpect(status().isUnauthorized());
        for (String token : List.of("mai", "lan")) {
            mvc.perform(put(path(event)).header("Authorization", bearer(token)).content(PNG))
                    .andExpect(status().isForbidden());
            mvc.perform(delete(path(event)).header("Authorization", bearer(token))).andExpect(status().isForbidden());
            read(path(event) + "?v=" + admin, token).andExpect(status().isForbidden());
        }
        for (Object id : List.of(draft, internal, demo)) {
            mvc.perform(put(path(id)).header("Authorization", bearer("admin")).header("If-Match", "\"none\"")
                    .contentType(MediaType.IMAGE_PNG).content(PNG)).andExpect(status().isNotFound());
            mvc.perform(delete(path(id)).header("Authorization", bearer("admin")).header("If-Match", "\"none\""))
                    .andExpect(status().isNotFound());
        }
    }

    @Test
    void replacesLegacyImageAndInvalidatesRemovedVersions() throws Exception {
        jdbc.update("UPDATE booking_app.events SET image_url='/old.jpg' WHERE id=?", legacy);
        String detail = ADMIN_EVENTS + "/" + legacy;
        read(detail, "admin").andExpect(jsonPath("$.cover.imageUrl").value("/old.jpg"));
        String first = save(legacy, "none");
        String second = save(legacy, first);
        String url = "/api/v1/catalog/events/" + legacy + "/cover?v=";
        mvc.perform(get(url + first)).andExpect(status().isNotFound());
        mvc.perform(get(url + second)).andExpect(status().isOk()).andExpect(content().bytes(PNG));
        read(detail, "admin").andExpect(jsonPath("$.cover.imageUrl").value(url + second));
        mvc.perform(delete(path(legacy)).header("Authorization", bearer("admin"))
                .header("If-Match", "\"" + second + "\"")).andExpect(status().isNoContent());
        mvc.perform(get(url + second)).andExpect(status().isNotFound());
        read(detail, "admin").andExpect(jsonPath("$.cover.imageUrl").doesNotExist());
    }

    @Test
    void sharesPublishedCoverWithOwnerAndProtectsNewerEditsAndSalesStop() throws Exception {
        String first = save(event, "none");
        read(draftPath() + "/cover", "mai").andExpect(content().bytes(PNG));
        String ownerResponse = mvc.perform(put(draftPath() + "/cover").header("Authorization", bearer("mai"))
                .contentType(MediaType.IMAGE_PNG).content(PNG)).andReturn().getResponse().getContentAsString();
        String second = JsonPath.read(ownerResponse, "$.version");
        String auth = bearer("admin");
        mvc.perform(delete(path(event)).header("Authorization", auth)).andExpect(status().is(428));
        mvc.perform(delete(path(event)).header("Authorization", auth).header("If-Match", "\"" + first + "\""))
                .andExpect(status().isPreconditionFailed());
        mvc.perform(put(path(event)).header("Authorization", auth).header("If-Match", "\"" + first + "\"")
                .contentType(MediaType.IMAGE_PNG).content(PNG)).andExpect(status().isPreconditionFailed());
        mvc.perform(put(path(event)).header("Authorization", auth).header("If-Match", "\"" + second + "\"")
                .contentType(MediaType.IMAGE_PNG).content("bad")).andExpect(status().isUnsupportedMediaType());
        read(ADMIN_EVENTS + "/" + event, "admin").andExpect(jsonPath("$.cover.version").value(second));
        seedSaleDecision(event, 1, "STOP", admin, NOW, "Tạm dừng");
        String third = save(event, second);
        read(path(event) + "?v=" + third, "admin").andExpect(status().isOk()).andExpect(content().bytes(PNG));
        mvc.perform(get("/api/v1/catalog/events/" + event + "/cover?v=" + third)).andExpect(status().isNotFound());
        mvc.perform(delete(path(event)).header("Authorization", auth).header("If-Match", "\"" + third + "\""))
                .andExpect(status().isNoContent());
        read(draftPath() + "/cover", "mai").andExpect(status().isNotFound());
        read(ADMIN_EVENTS + "/" + event, "admin").andExpect(jsonPath("$.saleStatus").value("STOPPED"))
                .andExpect(jsonPath("$.revision").value(1));
    }
}
