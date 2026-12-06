-- CreateEnum
CREATE TYPE "RecurrenceType" AS ENUM ('NONE', 'DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('CLAIMED', 'SENT', 'FAILED');

-- CreateTable
CREATE TABLE "app_settings" (
    "key" VARCHAR(120) NOT NULL,
    "category" VARCHAR(60) NOT NULL,
    "label" VARCHAR(120) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "is_secret" BOOLEAN NOT NULL DEFAULT false,
    "value_plain" TEXT,
    "value_encrypted" TEXT,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "app_settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "bizcards" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "img_url" TEXT NOT NULL DEFAULT '',
    "head_str" VARCHAR(200) NOT NULL DEFAULT '',
    "body_str" TEXT NOT NULL DEFAULT '',
    "head_color" VARCHAR(32) NOT NULL DEFAULT '#111111',
    "body_color" VARCHAR(32) NOT NULL DEFAULT '#444444',
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "bizcards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bizcard_buttons" (
    "id" UUID NOT NULL,
    "bizcard_id" UUID NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "label" VARCHAR(120) NOT NULL DEFAULT '',
    "value" TEXT NOT NULL DEFAULT '',
    "behavior" VARCHAR(32) NOT NULL DEFAULT 'hide',
    "color" VARCHAR(32) NOT NULL DEFAULT '#00B900',

    CONSTRAINT "bizcard_buttons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customize_cards" (
    "id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "flex_json" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "customize_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scheduled_events" (
    "id" UUID NOT NULL,
    "message" TEXT NOT NULL,
    "img_url" TEXT,
    "start_date" VARCHAR(10) NOT NULL,
    "notify_time" VARCHAR(5) NOT NULL,
    "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Taipei',
    "recurrence_type" "RecurrenceType" NOT NULL DEFAULT 'NONE',
    "recurrence_interval" INTEGER NOT NULL DEFAULT 1,
    "end_date" VARCHAR(10),
    "channels" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "next_run_at" TIMESTAMPTZ(6),
    "last_notified_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "scheduled_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_deliveries" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "scheduled_for" TIMESTAMPTZ(6) NOT NULL,
    "status" "DeliveryStatus" NOT NULL DEFAULT 'CLAIMED',
    "channel_results" JSONB,
    "error_message" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),

    CONSTRAINT "event_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_notes" (
    "slug" VARCHAR(60) NOT NULL,
    "content_html" TEXT NOT NULL DEFAULT '',
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "system_notes_pkey" PRIMARY KEY ("slug")
);

-- CreateIndex
CREATE UNIQUE INDEX "bizcards_slug_key" ON "bizcards"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "bizcard_buttons_bizcard_id_slug_key" ON "bizcard_buttons"("bizcard_id", "slug");

-- CreateIndex
CREATE INDEX "scheduled_events_is_active_next_run_at_idx" ON "scheduled_events"("is_active", "next_run_at");

-- CreateIndex
CREATE UNIQUE INDEX "event_deliveries_event_id_scheduled_for_key" ON "event_deliveries"("event_id", "scheduled_for");

-- CreateIndex
CREATE INDEX "event_deliveries_event_id_created_at_idx" ON "event_deliveries"("event_id", "created_at");

-- AddForeignKey
ALTER TABLE "bizcard_buttons" ADD CONSTRAINT "bizcard_buttons_bizcard_id_fkey" FOREIGN KEY ("bizcard_id") REFERENCES "bizcards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_deliveries" ADD CONSTRAINT "event_deliveries_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "scheduled_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
