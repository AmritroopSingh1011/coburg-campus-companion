-- A third vocabulary, separate from allergens and additives (FR-10). Flat:
-- no parent_code. The source's "Fisch" icon is a menu line, while allergen 'd'
-- (Fisch) is a declaration; treating one as the other is a safety defect.

CREATE TABLE dietary_tags (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code              text NOT NULL UNIQUE,
  name_de           text NOT NULL,
  name_en           text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER dietary_tags_set_updated_at
  BEFORE UPDATE ON dietary_tags
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
