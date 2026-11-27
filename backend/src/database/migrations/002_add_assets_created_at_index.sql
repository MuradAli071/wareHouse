CREATE INDEX IF NOT EXISTS idx_assets_created_at_id
  ON assets (created_at DESC, id DESC);
