package vn.eventbooking.account;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Arrays;
import javax.imageio.ImageIO;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AvatarImageTest {
    @Test
    void storesOnlyTheDecodedSquareJpeg() throws IOException {
        byte[] jpeg = image("jpg", 256);
        byte[] padded = Arrays.copyOf(jpeg, jpeg.length + 64);
        padded[padded.length - 2] = (byte) 0xff;
        padded[padded.length - 1] = (byte) 0xd9;
        byte[] stored = AvatarImage.read(new ByteArrayInputStream(padded));
        assertThat(stored).hasSizeLessThan(padded.length);
        var decoded = ImageIO.read(new ByteArrayInputStream(stored));
        assertThat(decoded.getWidth()).isEqualTo(256);
        assertThat(decoded.getHeight()).isEqualTo(256);
    }

    @Test
    void rejectsOversizedTruncatedAndMislabeledFiles() throws IOException {
        reject(new byte[131073], HttpStatus.CONTENT_TOO_LARGE);
        reject(image("jpg", 257), HttpStatus.UNSUPPORTED_MEDIA_TYPE);
        reject(image("png", 256), HttpStatus.UNSUPPORTED_MEDIA_TYPE);
        reject(Arrays.copyOf(image("jpg", 256), 128), HttpStatus.UNSUPPORTED_MEDIA_TYPE);
        reject(new byte[]{0, 1, -1, -39}, HttpStatus.UNSUPPORTED_MEDIA_TYPE);
    }

    private static void reject(byte[] input, HttpStatus expected) {
        assertThatThrownBy(() -> AvatarImage.read(new ByteArrayInputStream(input)))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        error -> assertThat(error.getStatusCode()).isEqualTo(expected));
    }

    private static byte[] image(String format, int width) throws IOException {
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(width, 256, BufferedImage.TYPE_INT_RGB), format, bytes);
        return bytes.toByteArray();
    }
}
