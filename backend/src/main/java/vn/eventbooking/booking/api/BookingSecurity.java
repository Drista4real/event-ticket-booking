package vn.eventbooking.booking.api;

import java.util.List;

import jakarta.servlet.DispatcherType;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
class BookingSecurity {
    @Bean
    SecurityFilterChain bookingApi(HttpSecurity http, Environment environment) throws Exception {
        boolean demo = environment.matchesProfiles("demo & !prod");
        return http
                .csrf(csrf -> csrf.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> {
                    auth.dispatcherTypeMatchers(DispatcherType.ERROR).permitAll();
                    if (demo) {
                        auth.requestMatchers(HttpMethod.GET, "/", "/index.html", "/assets/**", "/healthz", "/admin").permitAll()
                                .requestMatchers(HttpMethod.HEAD, "/", "/index.html", "/assets/**").permitAll();
                    }
                    auth.requestMatchers(HttpMethod.GET, "/api/v1/catalog/events", "/api/v1/catalog/events/{eventId}",
                                    "/api/v1/catalog/events/{eventId}/cover",
                                    "/api/v1/catalog/sessions/{sessionId}/seats").permitAll()
                            .requestMatchers(HttpMethod.POST, "/api/v1/payment-gateway/results").permitAll()
                            .anyRequest().authenticated();
                })
                .oauth2ResourceServer(server -> server.jwt(jwt -> jwt.jwtAuthenticationConverter(token -> {
                    String subject = token.getSubject();
                    if (!ApiIds.isUuid(subject) || token.getExpiresAt() == null) {
                        throw new InvalidBearerTokenException("Missing or invalid customer token claims");
                    }
                    return new JwtAuthenticationToken(token, List.of(), subject);
                })))
                .build();
    }
}
