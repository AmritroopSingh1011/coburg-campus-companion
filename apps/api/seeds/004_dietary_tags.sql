-- v1 seeds only what FR-10 needs. The source's other icons (Regional, BIO,
-- Fisch and the rest) are a later feature and must never be loaded here or
-- into allergens.
--
-- The import maps the source's essenssymbole ids 54 to vegan and 53 to
-- vegetarian. Vegan dishes carry 54 without 53, so the vegetarian filter has
-- to include dishes tagged vegan.

INSERT INTO dietary_tags (code, name_de) VALUES
  ('vegan', 'Vegan'),
  ('vegetarian', 'Vegetarisch')
ON CONFLICT (code) DO UPDATE SET
  name_de = EXCLUDED.name_de;
