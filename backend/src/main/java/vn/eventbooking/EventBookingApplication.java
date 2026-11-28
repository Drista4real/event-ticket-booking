package vn.eventbooking;

import java.time.Clock;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class EventBookingApplication {
    @Bean
    Clock bookingClock() {
        return Clock.systemUTC();
    }

    public static void main(String[] args) {
        SpringApplication.run(EventBookingApplication.class, args);
    }
}
