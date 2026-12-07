package vn.eventbooking;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;

abstract class PaymentTestFixture extends SeatHoldIntegrationTest {
    static final UUID LINH = UUID.fromString("20000000-0000-0000-0000-000000000001");
    static final UUID MINH = UUID.fromString("20000000-0000-0000-0000-000000000002");
    static final UUID LATE_SESSION = UUID.fromString("00000000-0000-0000-0000-000000000021");
    static final BigDecimal BOOKED_PRICE = new BigDecimal("150000.50");

    static Clock gatewayClock() {
        return Clock.fixed(Instant.parse("2026-12-01T11:04:00Z"), ZoneOffset.UTC);
    }
}
