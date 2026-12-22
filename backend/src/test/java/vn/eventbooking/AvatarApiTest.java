package vn.eventbooking;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.Instant;
import java.util.UUID;
import javax.imageio.ImageIO;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@AutoConfigureMockMvc
class AvatarApiTest extends SeatHoldIntegrationTest {
    private static final String API = "/api/v1/me/avatar";
    @Autowired MockMvc mvc;
    @MockitoBean JwtDecoder decoder;

    @Test
    void readsAndDeletesOnlyTheSignedInUsersAvatar() throws Exception {
        for (var name : new String[]{"lan", "minh"}) {
            when(decoder.decode(name)).thenReturn(Jwt.withTokenValue(name).header("alg", "RS256")
                    .subject(UUID.randomUUID().toString()).expiresAt(Instant.now().plusSeconds(600)).build());
        }
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(256, 256, BufferedImage.TYPE_INT_RGB), "jpg", bytes);
        mvc.perform(get(API)).andExpect(status().isUnauthorized());
        mvc.perform(put(API).contentType(MediaType.IMAGE_JPEG).content(bytes.toByteArray()))
                .andExpect(status().isUnauthorized());
        mvc.perform(put(API).header("Authorization", "Bearer lan")
                .contentType(MediaType.IMAGE_JPEG).content(bytes.toByteArray())).andExpect(status().isNoContent());
        mvc.perform(get(API).header("Authorization", "Bearer minh")).andExpect(status().isNoContent());
        mvc.perform(delete(API).header("Authorization", "Bearer minh")).andExpect(status().isNoContent());
        mvc.perform(put(API).header("Authorization", "Bearer lan")
                .contentType(MediaType.IMAGE_JPEG).content("invalid")).andExpect(status().isUnsupportedMediaType());
        mvc.perform(get(API).header("Authorization", "Bearer lan")).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(content().contentType(MediaType.IMAGE_JPEG));
        mvc.perform(delete(API).header("Authorization", "Bearer lan")).andExpect(status().isNoContent());
        mvc.perform(get(API).header("Authorization", "Bearer lan")).andExpect(status().isNoContent());
    }
}
