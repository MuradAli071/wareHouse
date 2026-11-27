ALTER TABLE assets ADD COLUMN zone TEXT;
ALTER TABLE assets ADD COLUMN aisle TEXT;
ALTER TABLE assets ADD COLUMN rack TEXT;
ALTER TABLE assets ADD COLUMN shelf_bin TEXT;
ALTER TABLE assets ADD COLUMN status TEXT NOT NULL DEFAULT 'Available'
  CHECK (status IN ('Available', 'In use', 'Under repair', 'Missing', 'Retired'));
ALTER TABLE assets ADD COLUMN updated_at TEXT NOT NULL DEFAULT '';

UPDATE assets
SET updated_at = created_at
WHERE updated_at = '';

CREATE TABLE asset_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  from_zone TEXT,
  from_aisle TEXT,
  from_rack TEXT,
  from_shelf_bin TEXT,
  to_zone TEXT,
  to_aisle TEXT,
  to_rack TEXT,
  to_shelf_bin TEXT,
  moved_by TEXT NOT NULL
    CHECK (length(trim(moved_by)) > 0 AND moved_by = trim(moved_by)),
  moved_at TEXT NOT NULL
);

CREATE INDEX idx_asset_movements_asset_moved_at
  ON asset_movements (asset_id, moved_at DESC, id DESC);
