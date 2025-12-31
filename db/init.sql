CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ps_store_url TEXT UNIQUE,
  title TEXT NOT NULL,
  edition TEXT,
  cover_url TEXT,
  platforms TEXT[] DEFAULT '{}',
  ru_text BOOLEAN,
  ru_voice BOOLEAN,
  subscription TEXT DEFAULT 'none', -- none | extra | eaplay | unknown
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);

CREATE TABLE IF NOT EXISTS offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID REFERENCES games(id) ON DELETE CASCADE,
  region TEXT NOT NULL, -- TR | UA
  price_current NUMERIC,
  price_old NUMERIC,
  currency TEXT,
  discount_percent INT,
  discount_end TIMESTAMP,
  updated_at TIMESTAMP DEFAULT now(),
  UNIQUE (game_id, region)
);

CREATE INDEX IF NOT EXISTS idx_offers_region ON offers(region);
CREATE INDEX IF NOT EXISTS idx_offers_discount_end ON offers(discount_end);
