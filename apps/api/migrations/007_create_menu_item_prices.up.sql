-- One row per dish per price tier (FR-4). Four tiers, confirmed 07.12.2026.
-- All four come from the source; none is ever derived from the student price.

CREATE TABLE menu_item_prices (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  menu_item_id      bigint NOT NULL REFERENCES menu_items (id) ON DELETE CASCADE,
  -- The source's own keys, stored verbatim. German labels are the client's job.
  tier              text NOT NULL,
  -- Integer cents, never float (NFR-25).
  amount_cents      integer NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT menu_item_prices_tier_check CHECK (
    tier IN ('student', 'staff', 'guests', 'special_price')
  ),
  CONSTRAINT menu_item_prices_amount_cents_check CHECK (amount_cents >= 0),
  CONSTRAINT menu_item_prices_item_tier_key UNIQUE (menu_item_id, tier)
);

CREATE TRIGGER menu_item_prices_set_updated_at
  BEFORE UPDATE ON menu_item_prices
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
