import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = join(__dirname, '..', 'data');
mkdirSync(dataDir, { recursive: true });

export const db = new Database(join(dataDir, 'hub.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS clinics (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    name         TEXT NOT NULL,
    specialty    TEXT NOT NULL,           -- esthetique | ophtalmologie | medical | dentaire | ...
    city         TEXT,
    brand_tone   TEXT,                    -- ex: "professionnel et rassurant"
    brand_colors TEXT,                    -- ex: "#0A6E7C, #FFFFFF"
    audience     TEXT,                    -- ex: "patients 30-55 ans"
    created_at   TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS social_accounts (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    clinic_id    INTEGER NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    platform     TEXT NOT NULL,           -- instagram | linkedin
    handle       TEXT NOT NULL,
    external_id  TEXT,                    -- IG business id / LinkedIn org urn
    access_token TEXT,                    -- chiffré/secret en prod ; sandbox sinon
    status       TEXT NOT NULL DEFAULT 'connected',
    connected_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(clinic_id, platform)
  );

  CREATE TABLE IF NOT EXISTS posts (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    clinic_id     INTEGER NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    topic         TEXT NOT NULL,
    caption       TEXT,
    hashtags      TEXT,
    visual_prompt TEXT,
    visual_url    TEXT,
    platforms     TEXT NOT NULL DEFAULT '[]', -- json: ["instagram","linkedin"]
    status        TEXT NOT NULL DEFAULT 'draft',
        -- draft | pending_review | approved | scheduled | published | rejected
    scheduled_at  TEXT,
    published_at  TEXT,
    review_notes  TEXT,
    created_at    TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS publish_log (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id     INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    platform    TEXT NOT NULL,
    status      TEXT NOT NULL,            -- success | error
    external_id TEXT,
    detail      TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

export default db;
