package vn.eventbooking.booking.application;

public class SeatHoldException extends RuntimeException {
    public enum Reason {
        INVALID_SELECTION, SESSION_NOT_FOUND, SESSION_CLOSED, EVENT_SALES_STOPPED, SEAT_NOT_FOUND, SEAT_HELD, SEAT_SOLD, PRICE_CHANGED
    }

    private final Reason reason;

    public SeatHoldException(Reason reason) {
        super(reason.name());
        this.reason = reason;
    }

    public Reason reason() {
        return reason;
    }
}
