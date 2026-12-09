package vn.eventbooking.demo.api;

import java.net.URI;

import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("demo & !prod")
class AdminEntryController {
    @GetMapping("/admin")
    ResponseEntity<Void> adminEntry() {
        return ResponseEntity.status(HttpStatus.FOUND).location(URI.create("/#/admin")).build();
    }
}
