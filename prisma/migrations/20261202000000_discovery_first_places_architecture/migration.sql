-- Safe non-destructive migration for Discovery-First Canonical Place Architecture
-- Preserves existing spots, routes, comments, saved_items, journeys, and moments tables.

-- CreateTable: destinations
CREATE TABLE IF NOT EXISTS "destinations" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "slug" VARCHAR(180) NOT NULL,
    "normalized_name" VARCHAR(180) NOT NULL,
    "country" VARCHAR(100),
    "state" VARCHAR(100),
    "overview" TEXT,
    "cover_image" TEXT,
    "latitude" DECIMAL(10,8),
    "longitude" DECIMAL(11,8),
    "search_count" INTEGER NOT NULL DEFAULT 0,
    "discovery_status" VARCHAR(40) NOT NULL DEFAULT 'PENDING',
    "last_discovered_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "destinations_pkey" PRIMARY KEY ("id")
);

-- CreateTable: places
CREATE TABLE IF NOT EXISTS "places" (
    "id" TEXT NOT NULL,
    "destination_id" TEXT,
    "canonical_key" VARCHAR(255) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "normalized_name" VARCHAR(200) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "description" TEXT,
    "short_summary" TEXT,
    "location" VARCHAR(200),
    "latitude" DECIMAL(10,8),
    "longitude" DECIMAL(11,8),
    "primary_image" TEXT,
    "images" JSONB DEFAULT '[]',
    "legacy_spot_id" INTEGER,
    "route_usage_count" INTEGER NOT NULL DEFAULT 0,
    "save_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "places_pkey" PRIMARY KEY ("id")
);

-- CreateTable: place_external_ids
CREATE TABLE IF NOT EXISTS "place_external_ids" (
    "id" TEXT NOT NULL,
    "place_id" TEXT NOT NULL,
    "provider" VARCHAR(60) NOT NULL,
    "external_id" VARCHAR(255) NOT NULL,
    "raw_payload" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "place_external_ids_pkey" PRIMARY KEY ("id")
);

-- CreateTable: video_contents
CREATE TABLE IF NOT EXISTS "video_contents" (
    "id" TEXT NOT NULL,
    "place_id" TEXT NOT NULL,
    "platform" VARCHAR(40) NOT NULL,
    "external_video_id" VARCHAR(150),
    "title" VARCHAR(250),
    "creator_handle" VARCHAR(120),
    "video_url" TEXT NOT NULL,
    "thumbnail_url" TEXT,
    "duration_seconds" INTEGER,
    "published_at" TIMESTAMP(3),
    "ai_summary" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "video_contents_pkey" PRIMARY KEY ("id")
);

-- CreateTable: discovery_jobs
CREATE TABLE IF NOT EXISTS "discovery_jobs" (
    "id" TEXT NOT NULL,
    "destination_id" TEXT NOT NULL,
    "query" VARCHAR(200) NOT NULL,
    "status" VARCHAR(40) NOT NULL DEFAULT 'PENDING_AI_INTEGRATION',
    "provider_summary" JSONB,
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "discovery_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable: destination_search_history
CREATE TABLE IF NOT EXISTS "destination_search_history" (
    "id" TEXT NOT NULL,
    "user_id" INTEGER,
    "destination_id" TEXT,
    "query" VARCHAR(200) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "destination_search_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable: route_stops
CREATE TABLE IF NOT EXISTS "route_stops" (
    "id" TEXT NOT NULL,
    "route_id" INTEGER NOT NULL,
    "place_id" TEXT NOT NULL,
    "stop_order" INTEGER NOT NULL,
    "distance_from_start" VARCHAR(50),
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "route_stops_pkey" PRIMARY KEY ("id")
);

-- AlterTable: comments & saved_items (additive nullable columns)
ALTER TABLE "comments" ADD COLUMN IF NOT EXISTS "place_id" TEXT;
ALTER TABLE "saved_items" ADD COLUMN IF NOT EXISTS "place_id" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "destinations_slug_key" ON "destinations"("slug");
CREATE UNIQUE INDEX IF NOT EXISTS "destinations_normalized_name_key" ON "destinations"("normalized_name");

CREATE UNIQUE INDEX IF NOT EXISTS "places_canonical_key_key" ON "places"("canonical_key");
CREATE UNIQUE INDEX IF NOT EXISTS "places_legacy_spot_id_key" ON "places"("legacy_spot_id");
CREATE INDEX IF NOT EXISTS "places_normalized_name_idx" ON "places"("normalized_name");
CREATE INDEX IF NOT EXISTS "places_destination_id_idx" ON "places"("destination_id");

CREATE UNIQUE INDEX IF NOT EXISTS "place_external_ids_provider_external_id_key" ON "place_external_ids"("provider", "external_id");
CREATE INDEX IF NOT EXISTS "place_external_ids_place_id_idx" ON "place_external_ids"("place_id");

CREATE UNIQUE INDEX IF NOT EXISTS "video_contents_place_id_platform_video_url_key" ON "video_contents"("place_id", "platform", "video_url");
CREATE INDEX IF NOT EXISTS "video_contents_place_id_platform_idx" ON "video_contents"("place_id", "platform");

CREATE INDEX IF NOT EXISTS "discovery_jobs_destination_id_idx" ON "discovery_jobs"("destination_id");
CREATE INDEX IF NOT EXISTS "destination_search_history_user_id_created_at_idx" ON "destination_search_history"("user_id", "created_at");

CREATE UNIQUE INDEX IF NOT EXISTS "route_stops_route_id_stop_order_key" ON "route_stops"("route_id", "stop_order");
CREATE INDEX IF NOT EXISTS "route_stops_place_id_idx" ON "route_stops"("place_id");

-- AddForeignKey
ALTER TABLE "places" ADD CONSTRAINT "places_destination_id_fkey" FOREIGN KEY ("destination_id") REFERENCES "destinations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "place_external_ids" ADD CONSTRAINT "place_external_ids_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "video_contents" ADD CONSTRAINT "video_contents_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "discovery_jobs" ADD CONSTRAINT "discovery_jobs_destination_id_fkey" FOREIGN KEY ("destination_id") REFERENCES "destinations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "destination_search_history" ADD CONSTRAINT "destination_search_history_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "destination_search_history" ADD CONSTRAINT "destination_search_history_destination_id_fkey" FOREIGN KEY ("destination_id") REFERENCES "destinations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "route_stops" ADD CONSTRAINT "route_stops_route_id_fkey" FOREIGN KEY ("route_id") REFERENCES "routes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "route_stops" ADD CONSTRAINT "route_stops_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "comments" ADD CONSTRAINT "comments_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "saved_items" ADD CONSTRAINT "saved_items_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE CASCADE ON UPDATE CASCADE;
