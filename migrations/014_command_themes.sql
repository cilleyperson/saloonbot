-- =====================================================
-- Themes per command, and muting themes in a chat
-- =====================================================
-- The migration runner has no transaction, so every statement here must be
-- safe to run again after a partial failure.

-- A channel's theme for one built-in command, used in every chat it connects to.
-- No row: use the chat's theme. NULL pack_id: no theme for this command.
CREATE TABLE IF NOT EXISTS command_themes (
  channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  command_name TEXT NOT NULL,
  pack_id INTEGER REFERENCES personality_packs(id) ON DELETE CASCADE,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (channel_id, command_name)
);

-- Chats where !personality off turned off every theme, command themes included.
CREATE TABLE IF NOT EXISTS muted_chats (
  chat_name TEXT PRIMARY KEY,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Saloon RPG phrases for the included pack, unless it already has some.
INSERT INTO personality_templates (pack_id, event_type, template_text)
SELECT p.id, 'saloon_response', t.column1
FROM personality_packs p
CROSS JOIN (VALUES
  ('Well howdy, partner! {response}'),
  ('The barkeep leans over and says... {response}'),
  ('Word around the saloon is... {response}'),
  ('The piano stops playin... {response}'),
  ('The sheriff tips his hat. {response}'),
  ('Listen up, cowpokes! {response}')
) t
WHERE p.is_default = 1
  AND NOT EXISTS (
    SELECT 1 FROM personality_templates WHERE pack_id = p.id AND event_type = 'saloon_response'
  );
