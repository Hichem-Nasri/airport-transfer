package com.airporttransfer.catalog;

import com.airporttransfer.common.ApiException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Public: typical distance and duration of a route, shown next to the vehicles. */
@RestController
@RequestMapping("/api/public/route-estimate")
public class RouteEstimateController {

    public record RouteEstimateDto(int distanceKm, int durationMinutes) {
    }

    private final RouteEstimateRepository estimates;

    public RouteEstimateController(RouteEstimateRepository estimates) {
        this.estimates = estimates;
    }

    @GetMapping
    public RouteEstimateDto get(@RequestParam Long airportId, @RequestParam Long zoneId) {
        return estimates.findByAirportIdAndZoneId(airportId, zoneId)
            .map(e -> new RouteEstimateDto(e.getDistanceKm(), e.getDurationMinutes()))
            .orElseThrow(() -> ApiException.notFound("ROUTE_ESTIMATE_NOT_FOUND", "No estimate for this route"));
    }
}
