const { getDb, transaction } = require('../index');
const { SKILLS, CLASSES } = require('../../game/rules');

const DAILY_COUNTS = ['messages', 'commands', 'events', 'joiners', 'dropped'];
const MIN_BUDGET = 2; // an event needs an announcement and a result
const MAX_BUDGET = 20;

function toChat(row) {
  return row ? { ...row, is_enabled: Boolean(row.is_enabled) } : null;
}

function getChatByRoom(roomId) {
  return toChat(getDb().prepare('SELECT * FROM game_chats WHERE room_id = ?').get(roomId));
}

function getChatByName(chatName) {
  return toChat(getDb().prepare(
    'SELECT * FROM game_chats WHERE chat_name = ? ORDER BY updated_at DESC LIMIT 1'
  ).get(chatName.toLowerCase()));
}

/**
 * Record that the streamer agreed, and turn the game on.
 * @param {string} roomId - Twitch user ID of the chat's streamer
 * @param {string} chatName - Chat name
 * @param {string} agreedBy - Admin who confirmed the agreement
 */
function recordAgreement(roomId, chatName, agreedBy) {
  getDb().prepare(`
    INSERT INTO game_chats (room_id, chat_name, is_enabled, agreed_by, agreed_at)
    VALUES (?, ?, 1, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(room_id) DO UPDATE SET
      chat_name = excluded.chat_name, is_enabled = 1, agreed_by = excluded.agreed_by,
      agreed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
  `).run(roomId, chatName.toLowerCase(), agreedBy);
  return getChatByRoom(roomId);
}

/** Turns the game off as well; player progress is kept. */
function withdrawAgreement(roomId) {
  getDb().prepare(`
    UPDATE game_chats SET is_enabled = 0, agreed_by = NULL, agreed_at = NULL, updated_at = CURRENT_TIMESTAMP
    WHERE room_id = ?
  `).run(roomId);
}

/**
 * Turning on only works while an agreement is on record.
 * @returns {boolean} Whether anything was updated
 */
function setEnabled(roomId, enabled) {
  return getDb().prepare(`
    UPDATE game_chats SET is_enabled = ?, updated_at = CURRENT_TIMESTAMP
    WHERE room_id = ? AND (? = 0 OR agreed_at IS NOT NULL)
  `).run(enabled ? 1 : 0, roomId, enabled ? 1 : 0).changes > 0;
}

function setBudget(roomId, messagesPerMinute) {
  if (!Number.isInteger(messagesPerMinute) || messagesPerMinute < MIN_BUDGET || messagesPerMinute > MAX_BUDGET) {
    throw new Error(`Message budget must be a whole number from ${MIN_BUDGET} to ${MAX_BUDGET}`);
  }
  getDb().prepare(
    'UPDATE game_chats SET messages_per_minute = ?, updated_at = CURRENT_TIMESTAMP WHERE room_id = ?'
  ).run(messagesPerMinute, roomId);
}

/** Keep the stored name current when a streamer renames their channel. */
function renameChat(roomId, chatName) {
  getDb().prepare(
    'UPDATE game_chats SET chat_name = ?, updated_at = CURRENT_TIMESTAMP WHERE room_id = ?'
  ).run(chatName.toLowerCase(), roomId);
}

function getPlayer(roomId, userId) {
  return getDb().prepare('SELECT * FROM game_players WHERE room_id = ? AND user_id = ?').get(roomId, userId) || null;
}

/** Names can be reused on Twitch, so prefer the most recently active match. */
function findPlayerByName(roomId, username) {
  return getDb().prepare(
    'SELECT * FROM game_players WHERE room_id = ? AND username = ? ORDER BY updated_at DESC LIMIT 1'
  ).get(roomId, username.toLowerCase()) || null;
}

/** Add XP, creating the player on first sight, and return the player. */
function addXp(roomId, userId, username, amount) {
  return getDb().prepare(`
    INSERT INTO game_players (room_id, user_id, username, xp) VALUES (?, ?, ?, ?)
    ON CONFLICT(room_id, user_id) DO UPDATE SET
      xp = xp + excluded.xp, username = excluded.username, updated_at = CURRENT_TIMESTAMP
    RETURNING *
  `).get(roomId, userId, username.toLowerCase(), amount);
}

function setClass(roomId, userId, className) {
  if (!Object.hasOwn(CLASSES, className)) throw new Error(`Unknown class: ${className}`);
  getDb().prepare(
    'UPDATE game_players SET class = ?, updated_at = CURRENT_TIMESTAMP WHERE room_id = ? AND user_id = ?'
  ).run(className, roomId, userId);
}

function trainSkill(roomId, userId, skill) {
  if (!SKILLS.includes(skill)) throw new Error(`Unknown skill: ${skill}`);
  getDb().prepare(
    `UPDATE game_players SET ${skill} = ${skill} + 1, updated_at = CURRENT_TIMESTAMP WHERE room_id = ? AND user_id = ?`
  ).run(roomId, userId);
}

function markLevelSeen(roomId, userId, level) {
  getDb().prepare('UPDATE game_players SET last_level_seen = ? WHERE room_id = ? AND user_id = ?')
    .run(level, roomId, userId);
}

function setLastResult(roomId, userId, result) {
  getDb().prepare('UPDATE game_players SET last_result = ? WHERE room_id = ? AND user_id = ?')
    .run(result, roomId, userId);
}

function recordDuel(roomId, winnerId, loserId) {
  const db = getDb();
  db.prepare('UPDATE game_players SET duels_won = duels_won + 1 WHERE room_id = ? AND user_id = ?').run(roomId, winnerId);
  db.prepare('UPDATE game_players SET duels_lost = duels_lost + 1 WHERE room_id = ? AND user_id = ?').run(roomId, loserId);
}

function getLeaderboard(roomId, limit = 10) {
  return getDb().prepare(
    'SELECT * FROM game_players WHERE room_id = ? ORDER BY xp DESC, username LIMIT ?'
  ).all(roomId, limit);
}

function countPlayers(roomId) {
  return getDb().prepare('SELECT COUNT(*) AS n FROM game_players WHERE room_id = ?').get(roomId).n;
}

/** @returns {boolean} Whether the player existed in this room */
function resetPlayer(roomId, userId) {
  return getDb().prepare(`
    UPDATE game_players SET xp = 0, class = NULL, grit = 0, aim = 0, luck = 0, charm = 0,
      duels_won = 0, duels_lost = 0, last_level_seen = 1, last_result = NULL, updated_at = CURRENT_TIMESTAMP
    WHERE room_id = ? AND user_id = ?
  `).run(roomId, userId).changes > 0;
}

/** @returns {boolean} Whether the player existed in this room */
function deletePlayer(roomId, userId) {
  return getDb().prepare('DELETE FROM game_players WHERE room_id = ? AND user_id = ?').run(roomId, userId).changes > 0;
}

function countDaily(roomId, field, amount = 1) {
  if (!DAILY_COUNTS.includes(field)) throw new Error(`Unknown daily count: ${field}`);
  getDb().prepare(`
    INSERT INTO game_daily (room_id, day, ${field}) VALUES (?, date('now'), ?)
    ON CONFLICT(room_id, day) DO UPDATE SET ${field} = ${field} + excluded.${field}
  `).run(roomId, amount);
}

function getDaily(roomId, days = 14) {
  return getDb().prepare('SELECT * FROM game_daily WHERE room_id = ? ORDER BY day DESC LIMIT ?').all(roomId, days);
}

module.exports = {
  MIN_BUDGET, MAX_BUDGET, transaction,
  getChatByRoom, getChatByName, recordAgreement, withdrawAgreement, setEnabled, setBudget, renameChat,
  getPlayer, findPlayerByName, addXp, setClass, trainSkill, markLevelSeen, setLastResult, recordDuel,
  getLeaderboard, countPlayers, resetPlayer, deletePlayer, countDaily, getDaily
};
