package vn.eventbooking.organizer;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Arrays;
import java.util.HexFormat;

import jakarta.servlet.http.HttpServletRequest;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.server.ResponseStatusException;

public record CoverUpload(String contentType, byte[] content) {
    private static final int MAX_BYTES = 2 * 1024 * 1024;
    private static final byte[] PNG_END = HexFormat.of().parseHex("0000000049454e44ae426082");
    private static final byte[] JPEG_END = HexFormat.of().parseHex("ffd9");

    public static CoverUpload read(HttpServletRequest request) {
        long declaredLength = request.getContentLengthLong();
        if (declaredLength > MAX_BYTES) throw tooLarge();

        byte[] content;
        try {
            content = request.getInputStream().readNBytes(MAX_BYTES + 1);
        } catch (IOException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INCOMPLETE_COVER", exception);
        }
        if (content.length > MAX_BYTES) throw tooLarge();
        if (declaredLength >= 0 && content.length != declaredLength) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INCOMPLETE_COVER");
        }

        String recognized = recognize(content);
        String header = request.getContentType();
        if (header != null) {
            String declaredType = header.split(";", 2)[0].strip();
            if (!MediaType.APPLICATION_OCTET_STREAM_VALUE.equalsIgnoreCase(declaredType)
                    && !recognized.equalsIgnoreCase(declaredType)) {
                throw invalidImage();
            }
        }
        return new CoverUpload(recognized, content);
    }

    private static String recognize(byte[] content) {
        // Inspect the header and end marker without allocating a decoded raster.
        try (var stream = new MemoryCacheImageInputStream(new ByteArrayInputStream(content))) {
            var readers = ImageIO.getImageReaders(stream);
            if (!readers.hasNext()) throw invalidImage();
            var reader = readers.next();
            try {
                String contentType = switch (reader.getFormatName()) {
                    case "png" -> requiredSuffix(content, PNG_END, MediaType.IMAGE_PNG_VALUE);
                    case "JPEG" -> requiredSuffix(content, JPEG_END, MediaType.IMAGE_JPEG_VALUE);
                    default -> throw invalidImage();
                };
                reader.setInput(stream, true, true);
                if (reader.getWidth(0) <= 0 || reader.getHeight(0) <= 0) throw invalidImage();
                return contentType;
            } finally {
                reader.dispose();
            }
        } catch (IOException exception) {
            throw invalidImage();
        }
    }

    private static String requiredSuffix(byte[] content, byte[] suffix, String contentType) {
        if (content.length < suffix.length || !Arrays.equals(content, content.length - suffix.length,
                content.length, suffix, 0, suffix.length)) {
            throw invalidImage();
        }
        return contentType;
    }

    private static ResponseStatusException invalidImage() {
        return new ResponseStatusException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "INVALID_COVER_FORMAT");
    }

    private static ResponseStatusException tooLarge() {
        return new ResponseStatusException(HttpStatus.CONTENT_TOO_LARGE, "COVER_TOO_LARGE");
    }
}
