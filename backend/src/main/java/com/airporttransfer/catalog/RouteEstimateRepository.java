package com.airporttransfer.catalog;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RouteEstimateRepository extends JpaRepository<RouteEstimate, Long> {

    Optional<RouteEstimate> findByAirportIdAndZoneId(Long airportId, Long zoneId);
}
