package vn.eventbooking.booking.application;

import java.math.BigDecimal;
import java.time.Instant;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

public record BookingDetail(@JsonUnwrapped SeatHoldReceipt receipt, String eventName, Instant startsAt,
                            @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal bookedPrice,
                            String currency, Instant serverNow) {}
