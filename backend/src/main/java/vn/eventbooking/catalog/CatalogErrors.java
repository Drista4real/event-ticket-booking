package vn.eventbooking.catalog;

import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice(assignableTypes = {
        PublicCatalogController.class, EventCatalogController.class, SessionSeatsController.class, DemoCatalogController.class
})
class CatalogErrors {
    @ExceptionHandler(CatalogQuery.EventSalesStopped.class)
    @ResponseStatus(HttpStatus.GONE)
    Map<String, String> salesStopped() {
        return Map.of("code", "EVENT_SALES_STOPPED");
    }
}
