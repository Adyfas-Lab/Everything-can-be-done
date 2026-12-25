ALTER TABLE "canvas_components" ADD COLUMN IF NOT EXISTS "appearance" jsonb NOT NULL DEFAULT '{}'::jsonb;
