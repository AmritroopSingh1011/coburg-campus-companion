-- German: transcribed from the site's Legende popup on 07.12.2026, character
-- for character. This is the Studierendenwerk's legend wording, not the legal
-- text, and it differs from it (Annex II says "daraus gewonnene Erzeugnisse").
-- Do not correct spelling, expand abbreviations or align it with the
-- regulation: the seed must match what the operator published, because it is
-- a safety document.
--
-- English: Annex II of Regulation (EU) No 1169/2011, Official Journal L 304/43
-- of 22.11.2011, quoted for the fourteen top-level codes. The sub-code names
-- are not in the regulation under these names: the eight nut words h1-h8 are
-- Annex II's own, while "<cereal> gluten" for a1-a5 follows the German
-- legend's construction, since the regulation names the cereals on their own.
--
-- The legend carries the footer "Änderungen vorbehalten", so this is a
-- snapshot and not a contract. That is why an unrecognised code is recorded in
-- menu_items.unknown_codes rather than dropped (FR-33).
--
-- 27 rows: 14 top-level, 5 gluten sub-codes, 8 nut sub-codes.
-- Parents are inserted before children because parent_code references code.

INSERT INTO allergens (code, parent_code, name_de, name_en) VALUES
  ('a', NULL, 'Glutenhaltige Getreide', 'Cereals containing gluten'),
  ('b', NULL, 'Krebstiere und daraus hergestellte Erzeugnisse', 'Crustaceans and products thereof'),
  ('c', NULL, 'Eier und daraus hergestellte Erzeugnisse', 'Eggs and products thereof'),
  ('d', NULL, 'Fisch und daraus hergestellte Erzeugnisse', 'Fish and products thereof'),
  ('e', NULL, 'Erdnüsse und daraus hergestellte Erzeugnisse', 'Peanuts and products thereof'),
  ('f', NULL, 'Sojabohnen und daraus hergestellte Erzeugnisse', 'Soybeans and products thereof'),
  ('g', NULL, 'Milch und daraus hergestellte Erzeugnisse', 'Milk and products thereof (including lactose)'),
  ('h', NULL, 'Schalenfrüchte', 'Nuts'),
  ('i', NULL, 'Sellerie und daraus hergestellte Erzeugnisse', 'Celery and products thereof'),
  ('j', NULL, 'Senf und daraus hergestellte Erzeugnisse', 'Mustard and products thereof'),
  ('k', NULL, 'Sesamsamen und daraus hergestellte Erzeugnisse', 'Sesame seeds and products thereof'),
  ('l', NULL, 'Schwefeldioxid und Sulphite', 'Sulphur dioxide and sulphites'),
  ('m', NULL, 'Lupinen und daraus hergestellte Erzeugnisse', 'Lupin and products thereof'),
  ('n', NULL, 'Weichtiere und daraus hergestellte Erzeugnisse', 'Molluscs and products thereof')
ON CONFLICT (code) DO UPDATE SET
  parent_code = EXCLUDED.parent_code,
  name_de     = EXCLUDED.name_de,
  name_en     = EXCLUDED.name_en;

INSERT INTO allergens (code, parent_code, name_de, name_en) VALUES
  ('a1', 'a', 'Weizengluten', 'Wheat gluten'),
  ('a2', 'a', 'Roggengluten', 'Rye gluten'),
  ('a3', 'a', 'Gerstengluten', 'Barley gluten'),
  ('a4', 'a', 'Hafergluten', 'Oat gluten'),
  ('a5', 'a', 'Dinkelgluten', 'Spelt gluten'),
  ('h1', 'h', 'Mandeln', 'Almonds'),
  ('h2', 'h', 'Haselnüsse', 'Hazelnuts'),
  ('h3', 'h', 'Walnüsse', 'Walnuts'),
  ('h4', 'h', 'Cashewnüsse', 'Cashews'),
  ('h5', 'h', 'Pecannüsse', 'Pecan nuts'),
  ('h6', 'h', 'Paranüsse', 'Brazil nuts'),
  ('h7', 'h', 'Pistazien', 'Pistachio nuts'),
  ('h8', 'h', 'Macadamianüsse', 'Macadamia or Queensland nuts')
ON CONFLICT (code) DO UPDATE SET
  parent_code = EXCLUDED.parent_code,
  name_de     = EXCLUDED.name_de,
  name_en     = EXCLUDED.name_en;
