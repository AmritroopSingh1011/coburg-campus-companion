-- One dish on one menu (FR-2).

CREATE TABLE menu_items (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  menu_id           bigint NOT NULL REFERENCES menus (id) ON DELETE CASCADE,
  name              text NOT NULL,
  -- English name from the source's title_eng; NULL when it sends none.
  name_en           text,
  description       text,
  -- The source's own category key, stored as sent. Display labels are the
  -- client's job, and the key works in both languages.
  category          text NOT NULL,
  -- A property of the dish, not of a price row: all four tier prices for a
  -- Snack/Salat entry are per 100 g. On the price row, four rows could
  -- disagree about what they measure.
  price_unit        text NOT NULL DEFAULT 'portion',
  position          integer NOT NULL DEFAULT 0,
  -- The source's rezeptur_id. Stable across days, so the import can recognise
  -- a dish again.
  source_recipe_id  integer,
  -- false means unknown, never safe (FR-15).
  has_allergen_data boolean NOT NULL DEFAULT false,
  -- Codes the source sent that match no seeded allergen or additive. Keeping
  -- them is the other half of FR-15: dropping an unrecognised code would
  -- present a dish as safe on data nobody has checked (FR-33).
  unknown_codes     text[] NOT NULL DEFAULT '{}',
  -- Hash of the source fields; lets the import skip unchanged dishes.
  source_hash       text NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT menu_items_category_check CHECK (
    category IN ('main', 'vegan', 'night', 'side', 'dessert', 'salad', 'pasta_counter', 'food_truck')
  ),
  CONSTRAINT menu_items_price_unit_check CHECK (price_unit IN ('portion', 'per_100g')),
  CONSTRAINT menu_items_position_check CHECK (position >= 0),
  -- Blocks duplicate dishes on re-import (FR-7).
  CONSTRAINT menu_items_menu_position_name_key UNIQUE (menu_id, position, name)
);

CREATE INDEX menu_items_menu_id_idx ON menu_items (menu_id);

CREATE TRIGGER menu_items_set_updated_at
  BEFORE UPDATE ON menu_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
