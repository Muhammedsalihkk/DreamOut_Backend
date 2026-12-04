-- Additive column for bookmarking destinations
ALTER TABLE "saved_items"
  ADD COLUMN IF NOT EXISTS "destination_id" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'saved_items_destination_id_fkey'
  ) THEN
    ALTER TABLE "saved_items"
      ADD CONSTRAINT "saved_items_destination_id_fkey"
      FOREIGN KEY ("destination_id") REFERENCES "destinations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
