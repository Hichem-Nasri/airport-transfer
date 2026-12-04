-- Step 14: Paris-Beauvais airport, Disneyland Paris as a pickup point, and the Van sold in the Paris zone.
-- DEMO prices (is_demo = TRUE): replace them in the admin tariff grid with the real ones; saving makes them real.

INSERT INTO airports (iata_code, name_fr, name_en, name_ar, country, time_zone, latitude, longitude) VALUES
 ('BVA', 'Paris-Beauvais',  'Paris-Beauvais',  'باريس بوفيه',     'FR', 'Europe/Paris', 49.454400, 2.112800),
 ('DLP', 'Disneyland Paris', 'Disneyland Paris', 'ديزني لاند باريس', 'FR', 'Europe/Paris', 48.867400, 2.783600);

INSERT INTO tariffs (airport_id, zone_id, vehicle_type_id, price, currency, is_demo)
SELECT a.id, z.id, v.id,
       CASE a.iata_code
         WHEN 'BVA' THEN CASE v.code WHEN 'ECO' THEN 180 WHEN 'ECO_PLUS' THEN 190 ELSE 230 END
         WHEN 'DLP' THEN CASE v.code WHEN 'ECO' THEN 90 WHEN 'ECO_PLUS' THEN 100 ELSE 130 END
         ELSE 190
       END,
       'EUR', TRUE
FROM airports a, zones z, vehicle_types v
WHERE z.code = 'FR01'
  AND ((a.iata_code IN ('BVA', 'DLP') AND v.code IN ('ECO', 'ECO_PLUS', 'VAN'))
       OR (a.iata_code IN ('ORY', 'CDG') AND v.code = 'VAN'));

UPDATE vehicle_types SET display_order = 6 WHERE code = 'VAN';
