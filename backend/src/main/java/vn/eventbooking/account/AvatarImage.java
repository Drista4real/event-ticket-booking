package vn.eventbooking.account;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

final class AvatarImage {
    private static final int MAX_BYTES = 128 * 1024;

    private AvatarImage() {}

    // The client crops before upload. Bound the decoded raster too, and discard metadata.
    static byte[] read(InputStream input) throws IOException {
        byte[] bytes = input.readNBytes(MAX_BYTES + 1);
        if (bytes.length > MAX_BYTES) throw new ResponseStatusException(HttpStatus.CONTENT_TOO_LARGE);
        if (bytes.length < 4 || bytes[bytes.length - 2] != (byte) 0xff || bytes[bytes.length - 1] != (byte) 0xd9) {
            throw invalid();
        }
        var reader = ImageIO.getImageReadersByFormatName("JPEG").next();
        var result = new ByteArrayOutputStream();
        try (var stream = new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes));
             var output = new MemoryCacheImageOutputStream(result)) {
            reader.setInput(stream, true, true);
            if (reader.getWidth(0) != 256 || reader.getHeight(0) != 256) throw invalid();
            if (!ImageIO.write(reader.read(0), "JPEG", output)) throw invalid();
        } catch (IOException | IllegalArgumentException exception) {
            throw invalid();
        } finally {
            reader.dispose();
        }
        return result.toByteArray();
    }

    private static ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "INVALID_AVATAR");
    }
}
