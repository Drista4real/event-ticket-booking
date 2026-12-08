package vn.eventbooking.booking.application;

public class SeatHoldException extends RuntimeException {
    public enum Reason {
        SESSION_NOT_FOUND, SESSION_CLOSED, SEAT_NOT_FOUND, SEAT_HELD, SEAT_SOLD, PRICE_CHANGED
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
