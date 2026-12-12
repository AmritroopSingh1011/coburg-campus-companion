CREATE TABLE menu_item_dietary_tags (
  menu_item_id      bigint NOT NULL REFERENCES menu_items (id) ON DELETE CASCADE,
  dietary_tag_id    bigint NOT NULL REFERENCES dietary_tags (id) ON DELETE RESTRICT,
  created_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (menu_item_id, dietary_tag_id)
);

CREATE INDEX menu_item_dietary_tags_dietary_tag_id_idx
  ON menu_item_dietary_tags (dietary_tag_id);
