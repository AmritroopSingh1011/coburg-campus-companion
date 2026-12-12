-- Reference list, seeded and not imported per day. Letter codes only:
-- allergens and additives are different things and live in separate tables.
-- Merging them would seed "contains colouring" as an allergen and let an
-- allergy filter act on it.

CREATE TABLE allergens (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- The source's code, verbatim and case-sensitive.
  code              text NOT NULL UNIQUE,
  -- 'a' for a1-a5, 'h' for h1-h8; NULL for a top-level code. Every allergen
  -- filter resolves children through this (FR-32).
  parent_code       text REFERENCES allergens (code),
  -- Verbatim from the published legend. Never corrected.
  name_de           text NOT NULL,
  name_en           text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT allergens_parent_not_self_check CHECK (parent_code IS NULL OR parent_code <> code)
);

CREATE INDEX allergens_parent_code_idx ON allergens (parent_code);

CREATE TRIGGER allergens_set_updated_at
  BEFORE UPDATE ON allergens
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
