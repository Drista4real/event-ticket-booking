package vn.eventbooking.booking.application;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonFormat;

public record BookingListEntry(UUID bookingId, String eventName, UUID sessionId, Instant startsAt,
                               UUID seatId, String seatNumber,
                               @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal bookedPrice,
                               String currency, Instant expiresAt, String status, int ticketCount,
                               List<SeatHoldReceipt.Item> items) {}
