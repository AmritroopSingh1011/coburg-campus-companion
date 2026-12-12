-- Confirmed 12.12.2026 from swo.bayern/mensen-und-cafeterien/. Addresses are
-- stored exactly as published. ON CONFLICT makes the file re-runnable.
--
-- v1 ships hauptmensa-coburg only. campus-design-coburg is seeded inactive
-- until the import is proven against one location (FR-6).

INSERT INTO mensa_locations (slug, external_id, name, address, is_active) VALUES
  ('hauptmensa-coburg', '320', 'Hauptmensa Coburg', 'Eisenacherstraße 7, 96450 Coburg', true),
  ('campus-design-coburg', '390', 'Mensa Campus Design', 'Am Hofbräuhaus 1, 96450 Coburg', false)
ON CONFLICT (slug) DO UPDATE SET
  external_id = EXCLUDED.external_id,
  name        = EXCLUDED.name,
  address     = EXCLUDED.address,
  is_active   = EXCLUDED.is_active;
