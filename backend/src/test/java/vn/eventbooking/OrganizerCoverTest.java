package vn.eventbooking;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Arrays;

import javax.imageio.ImageIO;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class OrganizerCoverTest extends OrganizerDraftContentFixture {
    @Test
    void storesOnePrivateCoverAndReturnsANewVersionAfterReplacement() throws Exception {
        read(EVENTS + "/" + event, "mai").andExpect(jsonPath("$.coverVersion").value(nullValue()));
        read(coverPath(), "mai").andExpect(status().isNotFound());

        byte[] original = image("png", 0xff8b54);
        String first = saveCover(MediaType.IMAGE_PNG, original);
        read(coverPath(), "mai").andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_PNG))
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(content().bytes(original));

        byte[] replacement = image("jpeg", 0x123456);
        String second = saveCover(MediaType.IMAGE_JPEG, replacement);
        assertThat(second).isNotEqualTo(first);
        read(EVENTS + "/" + event, "mai").andExpect(jsonPath("$.coverVersion").value(second));
        read(coverPath(), "mai").andExpect(content().contentType(MediaType.IMAGE_JPEG))
                .andExpect(content().bytes(replacement));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.organizer_covers", Integer.class)).isOne();
    }

    @Test
    void keepsTheOldCoverAndDraftFieldsWhenReplacementIsInterrupted() throws Exception {
        mvc.perform(patch(EVENTS + "/{event}", event).header("Authorization", bearer("mai"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"description\":\"Một buổi làm gốm\",\"location\":\"Quận 3\"}"))
                .andExpect(status().isOk());
        byte[] original = image("jpeg", 0x193859);
        String version = saveCover(MediaType.IMAGE_JPEG, original);

        byte[] replacement = image("png", 0x925137);
        upload("mai", MediaType.IMAGE_PNG, Arrays.copyOf(replacement, replacement.length - 14))
                .andExpect(status().isUnsupportedMediaType());
        read(EVENTS + "/" + event, "mai").andExpect(jsonPath("$.coverVersion").value(version))
                .andExpect(jsonPath("$.description").value("Một buổi làm gốm"))
                .andExpect(jsonPath("$.location").value("Quận 3"));
        read(coverPath(), "mai").andExpect(content().bytes(original));
    }

    @Test
    void rejectsWrongMediaAndFilesOverTwoMiB() throws Exception {
        upload("mai", MediaType.IMAGE_JPEG, image("png", 0x719234)).andExpect(status().isUnsupportedMediaType());
        upload("mai", MediaType.IMAGE_PNG, new byte[]{1, 2, 3}).andExpect(status().isUnsupportedMediaType());
        upload("mai", MediaType.IMAGE_PNG, new byte[2 * 1024 * 1024 + 1])
                .andExpect(status().isContentTooLarge());
        read(coverPath(), "mai").andExpect(status().isNotFound());
    }

    @Test
    void anAndLanCannotReadOrReplaceMaisCover() throws Exception {
        byte[] original = image("png", 0x452795);
        byte[] replacement = image("png", 0x862918);
        saveCover(MediaType.IMAGE_PNG, original);

        mvc.perform(get(coverPath())).andExpect(status().isUnauthorized());
        read(coverPath(), "an").andExpect(status().isNotFound());
        read(coverPath(), "lan").andExpect(status().isForbidden());
        upload("an", MediaType.IMAGE_PNG, replacement).andExpect(status().isNotFound());
        upload("lan", MediaType.IMAGE_PNG, replacement).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/catalog/events/{id}", event)).andExpect(status().isNotFound());
        read(coverPath(), "mai").andExpect(content().bytes(original));
    }

    private String saveCover(MediaType type, byte[] bytes) throws Exception {
        String json = upload("mai", type, bytes).andExpect(status().isOk())
                .andExpect(jsonPath("$.version").isString()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(json, "$.version");
    }

    private ResultActions upload(String token, MediaType type, byte[] bytes) throws Exception {
        return mvc.perform(put(coverPath()).header("Authorization", bearer(token)).contentType(type).content(bytes));
    }

    private String coverPath() {
        return EVENTS + "/" + event + "/cover";
    }

    private static byte[] image(String format, int color) throws IOException {
        var image = new BufferedImage(3, 3, BufferedImage.TYPE_INT_RGB);
        image.setRGB(0, 0, color);
        var bytes = new ByteArrayOutputStream();
        assertThat(ImageIO.write(image, format, bytes)).isTrue();
        return bytes.toByteArray();
    }
}
