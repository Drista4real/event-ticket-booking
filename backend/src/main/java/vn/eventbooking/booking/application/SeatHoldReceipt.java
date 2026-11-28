package vn.eventbooking.booking.application;

import java.time.Instant;
import java.util.UUID;

public record SeatHoldReceipt(UUID bookingId, UUID sessionId, UUID seatId, String seatNumber,
                              String status, Instant expiresAt) {
}
