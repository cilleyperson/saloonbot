-- =====================================================
-- Saloon RPG and per-chat themes
-- =====================================================
-- The migration runner has no transaction, so every statement here must be
-- safe to run again after a partial failure (IF NOT EXISTS, no seed inserts).

-- Theme for a chat the bot joined that is not a registered channel.
-- Registered channels keep using channel_settings.active_personality_pack_id.
CREATE TABLE IF NOT EXISTS chat_themes (
  chat_name TEXT PRIMARY KEY,
  pack_id INTEGER NOT NULL REFERENCES personality_packs(id) ON DELETE CASCADE,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- One game per Twitch room, shared by every owner channel connected to it.
-- agreed_at is NULL when the streamer has not agreed or has withdrawn.
CREATE TABLE IF NOT EXISTS game_chats (
  room_id TEXT PRIMARY KEY,
  chat_name TEXT NOT NULL,
  is_enabled INTEGER NOT NULL DEFAULT 0,
  agreed_by TEXT,
  agreed_at TEXT,
  messages_per_minute INTEGER NOT NULL DEFAULT 6,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_game_chats_name ON game_chats(chat_name);

CREATE TABLE IF NOT EXISTS game_players (
  room_id TEXT NOT NULL REFERENCES game_chats(room_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  username TEXT NOT NULL,
  xp INTEGER NOT NULL DEFAULT 0,
  class TEXT,
  grit INTEGER NOT NULL DEFAULT 0,
  aim INTEGER NOT NULL DEFAULT 0,
  luck INTEGER NOT NULL DEFAULT 0,
  charm INTEGER NOT NULL DEFAULT 0,
  duels_won INTEGER NOT NULL DEFAULT 0,
  duels_lost INTEGER NOT NULL DEFAULT 0,
  last_level_seen INTEGER NOT NULL DEFAULT 1,
  last_result TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (room_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_game_players_xp ON game_players(room_id, xp DESC);
CREATE INDEX IF NOT EXISTS idx_game_players_name ON game_players(room_id, username);

CREATE TABLE IF NOT EXISTS game_daily (
  room_id TEXT NOT NULL REFERENCES game_chats(room_id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  messages INTEGER NOT NULL DEFAULT 0,
  commands INTEGER NOT NULL DEFAULT 0,
  events INTEGER NOT NULL DEFAULT 0,
  joiners INTEGER NOT NULL DEFAULT 0,
  dropped INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (room_id, day)
);
