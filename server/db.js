const { Pool } = require('pg');

const useSsl = process.env.DATABASE_SSL === 'true';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: useSsl ? { rejectUnauthorized: false } : false,
});

const schema = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  age INTEGER,
  gender TEXT,
  city TEXT,
  bio TEXT DEFAULT '',
  budget_min INTEGER DEFAULT 0,
  budget_max INTEGER DEFAULT 0,
  move_in_date DATE,
  occupation TEXT,
  has_room BOOLEAN DEFAULT FALSE,
  sleep_schedule TEXT,      -- early_bird | night_owl | flexible
  cleanliness INTEGER,      -- 1 (relaxed) .. 5 (very tidy)
  smoking TEXT,             -- no | outside | yes
  drinking TEXT,            -- no | social | often
  pets TEXT,                -- no | have | ok
  guests TEXT,              -- rarely | sometimes | often
  noise INTEGER,            -- 1 (quiet) .. 5 (lively)
  interests TEXT[] DEFAULT '{}',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS connections (
  id SERIAL PRIMARY KEY,
  from_user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | accepted | declined
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (from_user, to_user)
);

CREATE TABLE IF NOT EXISTS messages (
  id SERIAL PRIMARY KEY,
  from_user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_pair ON messages (from_user, to_user, created_at);
CREATE INDEX IF NOT EXISTS idx_profiles_city ON profiles (LOWER(city));
`;

async function init() {
  await pool.query(schema);
}

module.exports = { pool, init };
