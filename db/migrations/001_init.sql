
-- Migration 001: baseline for Phase 3A.
-- Creates a small app_info table that records the database schema generation.
-- Later migrations (002+) add jobs, analytics and media tables.

CREATE TABLE IF NOT EXISTS app_info (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
