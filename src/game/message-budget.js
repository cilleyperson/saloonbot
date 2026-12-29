/**
 * Limits how much the game talks. Twitch allows a non-moderator bot 20 messages
 * per 30 seconds across ALL chats and can silence it for an hour beyond that,
 * so the game keeps well below, leaving room for the bot's other replies.
 *
 * A reservation holds one slot for an event's result. Reserved slots count as
 * used until released, so a result always fits when its event ends.
 */
const GLOBAL_LIMIT = 8;
const GLOBAL_WINDOW_MS = 30 * 1000;
const ROOM_WINDOW_MS = 60 * 1000;

class MessageBudget {
  constructor() {
    this.sent = []; // { roomId, at }, oldest first
    this.reserved = new Map(); // roomId -> count
  }

  /** Whether `count` more messages fit, in this room and overall. */
  fits(roomId, roomLimit, count) {
    const now = Date.now();
    this.sent = this.sent.filter((m) => now - m.at < ROOM_WINDOW_MS);
    const inRoom = this.sent.filter((m) => m.roomId === roomId).length + (this.reserved.get(roomId) || 0);
    const overall = this.sent.filter((m) => now - m.at < GLOBAL_WINDOW_MS).length
      + [...this.reserved.values()].reduce((sum, n) => sum + n, 0);
    return inRoom + count <= roomLimit && overall + count <= GLOBAL_LIMIT;
  }

  /** Use one slot now. */
  take(roomId, roomLimit) {
    if (!this.fits(roomId, roomLimit, 1)) return false;
    this.sent.push({ roomId, at: Date.now() });
    return true;
  }

  /** Hold a slot for a result, only if the announcement fits as well. */
  reserve(roomId, roomLimit) {
    if (!this.fits(roomId, roomLimit, 2)) return false;
    this.reserved.set(roomId, (this.reserved.get(roomId) || 0) + 1);
    return true;
  }

  release(roomId) {
    const left = (this.reserved.get(roomId) || 0) - 1;
    if (left > 0) this.reserved.set(roomId, left);
    else this.reserved.delete(roomId);
  }
}

module.exports = MessageBudget;
