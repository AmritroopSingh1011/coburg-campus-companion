-- Transcribed from the site's Legende popup on 07.12.2026, character for
-- character. Do not correct spelling or expand abbreviations: the seed must
-- match what the operator published, because it is a safety document.
--
-- The legend carries the footer "Änderungen vorbehalten", so this is a
-- snapshot and not a contract. That is why an unrecognised code is recorded in
-- menu_items.unknown_codes rather than dropped (FR-33).
--
-- 27 rows: 14 top-level, 5 gluten sub-codes, 8 nut sub-codes.
-- Parents are inserted before children because parent_code references code.

INSERT INTO allergens (code, parent_code, name_de) VALUES
  ('a', NULL, 'Glutenhaltige Getreide'),
  ('b', NULL, 'Krebstiere und daraus hergestellte Erzeugnisse'),
  ('c', NULL, 'Eier und daraus hergestellte Erzeugnisse'),
  ('d', NULL, 'Fisch und daraus hergestellte Erzeugnisse'),
  ('e', NULL, 'Erdnüsse und daraus hergestellte Erzeugnisse'),
  ('f', NULL, 'Sojabohnen und daraus hergestellte Erzeugnisse'),
  ('g', NULL, 'Milch und daraus hergestellte Erzeugnisse'),
  ('h', NULL, 'Schalenfrüchte'),
  ('i', NULL, 'Sellerie und daraus hergestellte Erzeugnisse'),
  ('j', NULL, 'Senf und daraus hergestellte Erzeugnisse'),
  ('k', NULL, 'Sesamsamen und daraus hergestellte Erzeugnisse'),
  ('l', NULL, 'Schwefeldioxid und Sulphite'),
  ('m', NULL, 'Lupinen und daraus hergestellte Erzeugnisse'),
  ('n', NULL, 'Weichtiere und daraus hergestellte Erzeugnisse')
ON CONFLICT (code) DO UPDATE SET
  parent_code = EXCLUDED.parent_code,
  name_de     = EXCLUDED.name_de;

INSERT INTO allergens (code, parent_code, name_de) VALUES
  ('a1', 'a', 'Weizengluten'),
  ('a2', 'a', 'Roggengluten'),
  ('a3', 'a', 'Gerstengluten'),
  ('a4', 'a', 'Hafergluten'),
  ('a5', 'a', 'Dinkelgluten'),
  ('h1', 'h', 'Mandeln'),
  ('h2', 'h', 'Haselnüsse'),
  ('h3', 'h', 'Walnüsse'),
  ('h4', 'h', 'Cashewnüsse'),
  ('h5', 'h', 'Pecannüsse'),
  ('h6', 'h', 'Paranüsse'),
  ('h7', 'h', 'Pistazien'),
  ('h8', 'h', 'Macadamianüsse')
ON CONFLICT (code) DO UPDATE SET
  parent_code = EXCLUDED.parent_code,
  name_de     = EXCLUDED.name_de;
