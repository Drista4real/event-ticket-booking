package vn.eventbooking.account;

import java.io.IOException;
import java.security.Principal;
import java.util.UUID;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/me/avatar")
class AvatarController {
    private final Avatars avatars;

    AvatarController(Avatars avatars) {
        this.avatars = avatars;
    }

    @GetMapping
    ResponseEntity<byte[]> read(Principal principal) {
        return avatars.find(UUID.fromString(principal.getName()))
                .map(jpeg -> ResponseEntity.ok().cacheControl(CacheControl.noStore())
                        .contentType(MediaType.IMAGE_JPEG).body(jpeg))
                .orElseGet(() -> ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build());
    }

    @PutMapping(consumes = MediaType.IMAGE_JPEG_VALUE)
    ResponseEntity<Void> upload(Principal principal, HttpServletRequest request) throws IOException {
        byte[] jpeg = AvatarImage.read(request.getInputStream());
        avatars.save(UUID.fromString(principal.getName()), jpeg);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping
    ResponseEntity<Void> remove(Principal principal) {
        avatars.remove(UUID.fromString(principal.getName()));
        return ResponseEntity.noContent().build();
    }
}
