-- v1 seeds only what FR-10 needs. The source's other icons (Regional, BIO,
-- Fisch and the rest) are a later feature and must never be loaded here or
-- into allergens.
--
-- The import maps the source's essenssymbole ids 54 to vegan and 53 to
-- vegetarian. Vegan dishes carry 54 without 53, so the vegetarian filter has
-- to include dishes tagged vegan.

-- name_en is filled for completeness, not because the web app reads it: the
-- chips and tags are interface labels and come from de.json and en.json.
INSERT INTO dietary_tags (code, name_de, name_en) VALUES
  ('vegan', 'Vegan', 'Vegan'),
  ('vegetarian', 'Vegetarisch', 'Vegetarian')
ON CONFLICT (code) DO UPDATE SET
  name_de = EXCLUDED.name_de,
  name_en = EXCLUDED.name_en;
