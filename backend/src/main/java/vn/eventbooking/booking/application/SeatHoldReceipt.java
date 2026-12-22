package vn.eventbooking.booking.application;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonFormat;

public record SeatHoldReceipt(UUID bookingId, UUID sessionId, UUID seatId, String seatNumber,
                              String status, Instant expiresAt, List<Item> items) {
    public record Item(UUID seatId, String seatNumber,
                       @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal bookedPrice) {}

    public BigDecimal total() {
        return items.stream().map(Item::bookedPrice).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
