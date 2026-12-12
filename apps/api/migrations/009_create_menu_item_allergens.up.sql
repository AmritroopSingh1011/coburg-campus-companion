-- Rows record exactly the codes the source sent: a dish tagged a1 gets one
-- row for a1 and no row for a. The parent relationship is resolved through
-- allergens.parent_code when filtering, so the hierarchy is stored once.

CREATE TABLE menu_item_allergens (
  menu_item_id      bigint NOT NULL REFERENCES menu_items (id) ON DELETE CASCADE,
  -- RESTRICT, not CASCADE: deleting an allergen still referenced by a dish must
  -- fail rather than silently make that dish look safe.
  allergen_id       bigint NOT NULL REFERENCES allergens (id) ON DELETE RESTRICT,
  -- No updated_at: a link either exists or it does not.
  created_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (menu_item_id, allergen_id)
);

-- Exclusion filters start from the allergen (FR-11).
CREATE INDEX menu_item_allergens_allergen_id_idx ON menu_item_allergens (allergen_id);
