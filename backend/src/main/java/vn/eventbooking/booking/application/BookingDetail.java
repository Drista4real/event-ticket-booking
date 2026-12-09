package vn.eventbooking.booking.application;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

public record BookingDetail(@JsonUnwrapped SeatHoldReceipt receipt, String eventName, UUID eventId,
                            String eventVisibility, boolean eventSalesStopped, Instant startsAt,
                            @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal bookedPrice,
                            String currency, Instant serverNow) {}
