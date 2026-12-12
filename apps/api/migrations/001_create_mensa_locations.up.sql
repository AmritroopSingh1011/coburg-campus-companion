-- One row per canteen or cafeteria (FR-6).

-- updated_at does not maintain itself. One shared function, used by a trigger
-- on every table that has the column, keeps it right even for rows changed by
-- hand in psql or by a seed file. The alternative, setting it in every UPDATE
-- statement, is one forgotten statement away from a stale timestamp.
CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  new.updated_at = now();
  RETURN new;
END;
$$;

CREATE TABLE mensa_locations (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug              text NOT NULL UNIQUE,
  name              text NOT NULL,
  address           text NOT NULL,
  -- Numeric location id at the source (320, 390). NULL only for a location the
  -- source does not carry. UNIQUE permits many NULLs, which is what we want.
  external_id       text UNIQUE,
  -- Hides a closed location without deleting its menu history.
  is_active         boolean NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER mensa_locations_set_updated_at
  BEFORE UPDATE ON mensa_locations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
