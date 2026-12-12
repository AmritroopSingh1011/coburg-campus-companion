CREATE TABLE menu_item_additives (
  menu_item_id      bigint NOT NULL REFERENCES menu_items (id) ON DELETE CASCADE,
  additive_id       bigint NOT NULL REFERENCES additives (id) ON DELETE RESTRICT,
  created_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (menu_item_id, additive_id)
);

-- No index on additive_id: additives are displayed, never filtered on (FR-34).
-- Add one if that ever changes.
