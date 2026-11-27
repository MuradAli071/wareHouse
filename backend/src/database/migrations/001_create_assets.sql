CREATE TABLE IF NOT EXISTS assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id TEXT NOT NULL UNIQUE
    CHECK (length(trim(asset_id)) > 0 AND asset_id = trim(asset_id)),
  category TEXT NOT NULL
    CHECK (length(trim(category)) > 0 AND category = trim(category)),
  image_path TEXT,
  created_at TEXT NOT NULL
);
