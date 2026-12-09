package vn.eventbooking.booking.api;

import java.util.regex.Pattern;

public final class ApiIds {
    private static final Pattern UUID_TEXT = Pattern.compile(
            "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}");

    private ApiIds() {}

    public static boolean isUuid(String text) {
        return text != null && UUID_TEXT.matcher(text).matches();
    }
}
