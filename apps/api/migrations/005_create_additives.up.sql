-- Numeric codes. Informational only, never a safety filter (FR-34).

CREATE TABLE additives (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- text, not integer: it is a label, never arithmetic.
  code              text NOT NULL UNIQUE,
  name_de           text NOT NULL,
  name_en           text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER additives_set_updated_at
  BEFORE UPDATE ON additives
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
