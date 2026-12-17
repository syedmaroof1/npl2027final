-- NPL 2027 — Supabase (PostgreSQL) Schema
-- Run this once in Supabase SQL Editor: https://supabase.com/dashboard → SQL Editor → New Query

CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS registrations (
  reg_id                       TEXT PRIMARY KEY,
  full_name                    TEXT NOT NULL,
  mobile                       TEXT NOT NULL,
  age                          INTEGER NOT NULL,
  taluka                       TEXT NOT NULL DEFAULT 'Kinwat',
  eligible                     BOOLEAN NOT NULL DEFAULT TRUE,
  pincode                      TEXT NOT NULL,
  village_or_ward              TEXT NOT NULL,
  affiliated_club              TEXT NOT NULL,
  player_photo_data_url        TEXT NOT NULL DEFAULT '',
  player_photo_thumb_data_url  TEXT NOT NULL DEFAULT '',
  player_photo_hash            TEXT NOT NULL DEFAULT '',
  aadhaar_digits               TEXT NOT NULL DEFAULT '',
  aadhaar_formatted            TEXT NOT NULL DEFAULT '',
  aadhaar_masked               TEXT NOT NULL DEFAULT '',
  aadhaar_verhoeff_valid       BOOLEAN NOT NULL DEFAULT FALSE,
  aadhaar_front_data_url       TEXT NOT NULL DEFAULT '',
  aadhaar_front_thumb_data_url TEXT NOT NULL DEFAULT '',
  aadhaar_front_hash           TEXT NOT NULL DEFAULT '',
  aadhaar_back_data_url        TEXT NOT NULL DEFAULT '',
  aadhaar_back_thumb_data_url  TEXT NOT NULL DEFAULT '',
  aadhaar_back_hash            TEXT NOT NULL DEFAULT '',
  playing_role                 TEXT NOT NULL,
  tshirt_size                  TEXT NOT NULL,
  batting_style                TEXT NOT NULL DEFAULT 'Right-Hand',
  bowling_style                TEXT NOT NULL DEFAULT 'Right-Arm Medium/Fast',
  whatsapp_contact             TEXT NOT NULL DEFAULT '9356902498',
  whatsapp_sent                BOOLEAN NOT NULL DEFAULT FALSE,
  whatsapp_sent_at             TIMESTAMPTZ,
  added_by_admin               BOOLEAN NOT NULL DEFAULT FALSE,
  status                       TEXT NOT NULL DEFAULT 'Pending',
  created_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                   TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_registrations_status     ON registrations(status);
CREATE INDEX IF NOT EXISTS idx_registrations_mobile     ON registrations(mobile);
CREATE INDEX IF NOT EXISTS idx_registrations_aadhaar    ON registrations(aadhaar_digits);
CREATE INDEX IF NOT EXISTS idx_registrations_created_at ON registrations(created_at DESC);

-- Row Level Security: service_role key (used server-side) bypasses RLS.
-- Disable RLS so the Netlify Function (service_role) has full access.
ALTER TABLE registrations DISABLE ROW LEVEL SECURITY;
ALTER TABLE meta           DISABLE ROW LEVEL SECURITY;

-- Atomic registration-ID sequence (replaces D1 meta counter)
CREATE OR REPLACE FUNCTION next_reg_seq() RETURNS INTEGER AS $$
DECLARE newval INTEGER;
BEGIN
  INSERT INTO meta (key, value) VALUES ('lastSeq', '0')
    ON CONFLICT (key) DO NOTHING;
  UPDATE meta SET value = (CAST(value AS INTEGER) + 1)::text
    WHERE key = 'lastSeq'
    RETURNING CAST(value AS INTEGER) INTO newval;
  RETURN newval;
END;
$$ LANGUAGE plpgsql;
