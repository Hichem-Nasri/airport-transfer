package com.airporttransfer.catalog;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Typical distance and driving time between an airport and a pricing zone (an estimate, not a live route). */
@Entity
@Table(name = "route_estimates")
public class RouteEstimate {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "airport_id", nullable = false)
    private Long airportId;

    @Column(name = "zone_id", nullable = false)
    private Long zoneId;

    @Column(name = "distance_km", nullable = false)
    private int distanceKm;

    @Column(name = "duration_minutes", nullable = false)
    private int durationMinutes;

    protected RouteEstimate() {
    }

    public int getDistanceKm() {
        return distanceKm;
    }

    public int getDurationMinutes() {
        return durationMinutes;
    }
}
