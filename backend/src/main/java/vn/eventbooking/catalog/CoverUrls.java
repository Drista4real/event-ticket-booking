package vn.eventbooking.catalog;

import java.net.URI;
import java.util.UUID;

public final class CoverUrls {
    private CoverUrls() {}

    public static String publicUrl(UUID eventId, UUID version) {
        return "/api/v1/catalog/events/" + eventId + "/cover?v=" + version;
    }

    public static String safeImageUrl(String value) {
        if (value == null) {
            return null;
        }
        try {
            URI uri = URI.create(value);
            boolean local = value.startsWith("/") && !value.startsWith("//") && uri.getRawAuthority() == null;
            boolean secureRemote = "https".equalsIgnoreCase(uri.getScheme())
                    && uri.getHost() != null && uri.getRawUserInfo() == null;
            return local || secureRemote ? value : null;
        } catch (IllegalArgumentException invalidUri) {
            return null;
        }
    }
}
