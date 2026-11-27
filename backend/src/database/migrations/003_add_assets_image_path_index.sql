CREATE UNIQUE INDEX IF NOT EXISTS idx_assets_image_path
  ON assets (image_path)
  WHERE image_path IS NOT NULL;
