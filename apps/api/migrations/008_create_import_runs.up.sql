-- Audit trail for FR-8. A failed run writes a row and changes nothing else.

CREATE TABLE import_runs (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  mensa_location_id bigint NOT NULL REFERENCES mensa_locations (id) ON DELETE CASCADE,
  source_url        text NOT NULL,
  started_at        timestamptz NOT NULL,
  -- NULL while running, or if the process died.
  finished_at       timestamptz,
  status            text NOT NULL,
  items_written     integer NOT NULL DEFAULT 0,
  -- NULL on success.
  error_message     text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT import_runs_status_check CHECK (status IN ('running', 'success', 'failed')),
  CONSTRAINT import_runs_items_written_check CHECK (items_written >= 0)
);

-- "Show the last run" is the only common query.
CREATE INDEX import_runs_location_started_at_idx
  ON import_runs (mensa_location_id, started_at DESC);

CREATE TRIGGER import_runs_set_updated_at
  BEFORE UPDATE ON import_runs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
