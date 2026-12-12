-- One row per location per day (FR-1, FR-3). A day the Mensa is closed has no
-- row at all; the API reports that as closed (FR-5), not as an error.

CREATE TABLE menus (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  mensa_location_id bigint NOT NULL REFERENCES mensa_locations (id) ON DELETE CASCADE,
  served_on         date NOT NULL,
  -- Drives the staleness notice in FR-9.
  imported_at       timestamptz NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  -- Makes re-importing the same day idempotent (FR-7).
  CONSTRAINT menus_location_served_on_key UNIQUE (mensa_location_id, served_on)
);

CREATE INDEX menus_served_on_idx ON menus (served_on);

CREATE TRIGGER menus_set_updated_at
  BEFORE UPDATE ON menus
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
