-- Step 19: bookings without an account (guest users) and typical distance and duration per route.
-- Distances and durations are ESTIMATES for the Paris zone (average traffic); the app shows them with "about".

ALTER TABLE users ADD COLUMN guest BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE route_estimates (
    id               BIGSERIAL PRIMARY KEY,
    airport_id       BIGINT  NOT NULL REFERENCES airports (id),
    zone_id          BIGINT  NOT NULL REFERENCES zones (id),
    distance_km      INTEGER NOT NULL CHECK (distance_km > 0),
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
    CONSTRAINT uq_route_estimate UNIQUE (airport_id, zone_id)
);

INSERT INTO route_estimates (airport_id, zone_id, distance_km, duration_minutes)
SELECT a.id, z.id, e.km, e.minutes
FROM (VALUES ('CDG', 35, 50), ('ORY', 20, 40), ('BVA', 85, 90), ('DLP', 40, 50)) AS e (iata, km, minutes)
JOIN airports a ON a.iata_code = e.iata
JOIN zones z ON z.code = 'FR01';
