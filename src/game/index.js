/**
 * Saloon RPG: a chat game that needs only chat messages, so it works in any
 * chat the bot has joined.
 *
 *   chat message ─▶ observe() ─▶ XP (silent)
 *               └─▶ handleCommand() ─▶ duels, heists ─▶ budget ─▶ chat
 *   raid/sub notices, RPS and trivia wins ─▶ awardFromMessage() (silent)
 *
 * Rules that must hold:
 * - The bot only speaks in reply to something a chatter typed.
 * - Event state changes before anything is awaited, so an event settles once.
 * - Results are saved before sending. A send can hang forever after a
 *   disconnect, so nothing waits for it.
 */
const repo = require('../database/repositories/game-repo');
const rules = require('./rules');
const MessageBudget = require('./message-budget');
const { sanitizeMessage } = require('../utils/template');
const { createChildLogger } = require('../utils/logger');

const logger = createChildLogger('game');

const XP_INTERVAL_MS = 60 * 1000;
const COMMAND_INTERVAL_MS = 5 * 1000;
const EVENT_WINDOW_MS = 60 * 1000;
const HEIST_COOLDOWN_MS = 10 * 60 * 1000;
const MAX_TRACKED = 5000;
const MAX_MESSAGE_LENGTH = 480; // below the splitter's limit, so one reply is one message

const OTHER_BOTS = new Set([
  'nightbot', 'streamelements', 'streamlabs', 'moobot', 'fossabot', 'wizebot', 'botrixoficial',
  'sery_bot', 'soundalerts', 'kofistreambot', 'pokemoncommunitygame', 'tangiabot', 'streamstickers'
]);

const RESULTS = {
  duel_won: 'won a duel',
  duel_lost: 'lost a duel',
  heist_won: 'pulled off a heist',
  heist_lost: 'got caught in a heist'
};

const normalize = (name) => name.replace(/^[#@]/, '').toLowerCase();

/** Shared Chat delivers a copy of messages typed in a partner's chat. */
const isSharedCopy = (msg) => Boolean(msg.sourceChannelId && msg.sourceChannelId !== msg.channelId);

/** A !command or a word++ counter. */
const isCommand = (text) => text.startsWith('!') || /^\w+\+\+$/.test(text);

class Game {
  /**
   * @param {PersonalityChatClient} chatClient
   * @param {ChannelManager} channelManager
   * @param {{random?: Function}} [options]
   */
  constructor(chatClient, channelManager, { random = Math.random } = {}) {
    this.chatClient = chatClient;
    this.channelManager = channelManager;
    this.random = random;
    this.budget = new MessageBudget();
    this.lastAward = new Map(); // 'roomId:userId:kind' -> timestamp
    this.lastText = new Map(); // 'roomId:userId' -> last message, memory only
    this.lastCommand = new Map(); // 'roomId:userId' -> timestamp
    this.lastHeist = new Map(); // roomId -> timestamp
    this.duels = new Map(); // roomId -> { chatName, from, to, timer }
    this.heists = new Map(); // roomId -> { chatName, crew: Map(userId -> username), timer }
    this.stopped = false;
  }

  /**
   * The chat's game, or null unless it is on, the streamer agreed, and an
   * active owner channel is still connected to this chat.
   */
  activeChat(roomId, chatName) {
    const chat = repo.getChatByRoom(roomId);
    if (!chat || !chat.is_enabled || !chat.agreed_at) return null;
    if (this.channelManager.getChannelsForChat(chatName).length === 0) return null;
    if (chat.chat_name !== chatName) repo.renameChat(roomId, chatName);
    return chat;
  }

  /**
   * Process one chat message. Never throws, so a game fault cannot block the
   * bot's normal commands.
   * @returns {boolean} Whether the message was a game command
   */
  onMessage(channelName, text, msg) {
    const roomId = msg?.channelId;
    const userId = msg?.userInfo?.userId;
    if (this.stopped || !roomId || !userId || !text || isSharedCopy(msg)) return false;

    try {
      const chatName = normalize(channelName);
      const player = { userId, username: msg.userInfo.userName.toLowerCase() };
      const trimmed = text.trim();
      const parts = trimmed.toLowerCase().split(/\s+/);

      if (parts[0] === '!saloon' && ['on', 'off'].includes(parts[1])) {
        return this.handleSwitch(roomId, chatName, player, parts[1], msg);
      }

      const chat = this.activeChat(roomId, chatName);
      if (!chat) return false;

      if (parts[0] === '!saloon') {
        this.handleCommand(chat, chatName, player, parts.slice(1));
        return true;
      }
      this.observe(roomId, player, trimmed);
      return false;
    } catch (error) {
      logger.error('Game failed on a chat message', { roomId, userId, error: error.message });
      return false;
    }
  }

  /** Silent XP for chatting. */
  observe(roomId, player, text) {
    if (this.isBot(player.username)) return;
    repo.countDaily(roomId, 'messages');
    if (isCommand(text)) return;

    const key = `${roomId}:${player.userId}`;
    const normalized = text.toLowerCase();
    if (this.lastText.get(key) === normalized) return;
    this.remember(this.lastText, key, normalized);
    this.award(roomId, player, 'chat');
  }

  isBot(username) {
    return OTHER_BOTS.has(username) || username === this.chatClient.currentNick?.toLowerCase();
  }

  /** Award XP at most once a minute per chatter for each kind. */
  award(roomId, player, kind, limitKey = kind) {
    const key = `${roomId}:${player.userId}:${limitKey}`;
    const now = Date.now();
    if (now - (this.lastAward.get(key) ?? -Infinity) < XP_INTERVAL_MS) return false;
    repo.addXp(roomId, player.userId, player.username, rules.XP[kind]);
    this.remember(this.lastAward, key, now);
    return true;
  }

  /**
   * Silent XP for a raid, sub, gift, or a win in another chat game.
   * @param {string} channelName
   * @param {Object} msg - Chat message or notice that carries the room
   * @param {string} kind - Key of rules.XP
   * @param {{userId: string, username: string}} [player] - Defaults to the message's sender
   */
  awardFromMessage(channelName, msg, kind, player) {
    try {
      const who = player || { userId: msg?.userInfo?.userId, username: msg?.userInfo?.userName };
      if (this.stopped || !msg?.channelId || !who.userId || !who.username || isSharedCopy(msg)) return;
      if (!this.activeChat(msg.channelId, normalize(channelName))) return;
      this.award(msg.channelId, { userId: who.userId, username: who.username.toLowerCase() }, kind);
    } catch (error) {
      logger.error('Failed to award game XP', { kind, roomId: msg?.channelId, error: error.message });
    }
  }

  /** !saloon on | off, for moderators and the streamer. */
  handleSwitch(roomId, chatName, player, action, msg) {
    const { isMod, isBroadcaster } = msg.userInfo;
    const chat = repo.getChatByRoom(roomId);
    if (!chat || !chat.agreed_at) return false;
    if (!isMod && !isBroadcaster) return chat.is_enabled;

    if (action === 'on') {
      if (chat.is_enabled) return true;
      if (this.channelManager.getChannelsForChat(chatName).length === 0) return false;
      repo.setEnabled(roomId, true);
      this.reply(chat, chatName, `The saloon is open! Type !saloon to see how to play.`);
    } else {
      if (isBroadcaster) repo.withdrawAgreement(roomId);
      else if (chat.is_enabled) repo.setEnabled(roomId, false);
      else return false;
      this.cancelRoom(roomId);
      this.reply(chat, chatName, 'The saloon is closed. Everyone keeps their progress.');
    }
    logger.info(`Game turned ${action} from chat`, { roomId, chatName, by: player.username, isBroadcaster });
    return true;
  }

  handleCommand(chat, chatName, player, [action = 'help', argument]) {
    const key = `${chat.room_id}:${player.userId}`;
    const now = Date.now();
    if (this.isBot(player.username)) return;
    if (now - (this.lastCommand.get(key) ?? -Infinity) < COMMAND_INTERVAL_MS) return;
    this.remember(this.lastCommand, key, now);
    repo.countDaily(chat.room_id, 'commands');

    const context = { chat, chatName, player, roomId: chat.room_id };
    switch (action) {
      case 'help': return this.reply(chat, chatName,
        `@${player.username}, chat to earn XP, then try !saloon me | class | train | top | duel @name | heist`);
      case 'me': return this.showPlayer(context);
      case 'class': return this.chooseClass(context, argument);
      case 'train': return this.train(context, argument);
      case 'top': return this.showTop(context);
      case 'duel': return this.startDuel(context, argument);
      case 'accept': return this.acceptDuel(context);
      case 'heist': return this.startHeist(context);
      case 'join': return this.joinHeist(context);
      default: return undefined; // unknown words get no reply
    }
  }

  /** The player's row, created on first use. */
  loadPlayer({ roomId, player }) {
    return repo.addXp(roomId, player.userId, player.username, 0);
  }

  showPlayer(context) {
    const { chat, chatName, player, roomId } = context;
    const row = this.loadPlayer(context);
    const level = rules.levelForXp(row.xp);
    const points = rules.pointsAvailable(row);
    const skills = rules.SKILLS.map((s) => `${s} ${rules.skillTotal(row, s)}`).join(', ');
    const parts = [
      `@${player.username}: level ${level} ${rules.CLASSES[row.class]?.name || 'drifter'}`,
      level < rules.MAX_LEVEL ? `XP ${row.xp}/${rules.xpForLevel(level + 1)}` : `XP ${row.xp}`,
      skills,
      `duels ${row.duels_won}-${row.duels_lost}`
    ];
    if (level > row.last_level_seen) parts.unshift(`🎉 Level up!`);
    if (points > 0) parts.push(`${points} to spend with !saloon train`);
    if (!row.class) parts.push('pick a class with !saloon class');
    if (RESULTS[row.last_result]) parts.push(`last: ${RESULTS[row.last_result]}`);
    if (this.reply(chat, chatName, parts.join(' | '))) repo.markLevelSeen(roomId, player.userId, level);
  }

  chooseClass(context, name) {
    const { chat, chatName, player, roomId } = context;
    if (!name || !Object.hasOwn(rules.CLASSES, name)) {
      const options = Object.entries(rules.CLASSES).map(([key, c]) => `${key} (+${c.skill})`).join(', ');
      this.reply(chat, chatName, `@${player.username}, pick one with !saloon class <name>: ${options}`);
      return;
    }
    this.loadPlayer(context);
    repo.setClass(roomId, player.userId, name);
    this.reply(chat, chatName, `@${player.username} is now a ${rules.CLASSES[name].name}!`);
  }

  train(context, skill) {
    const { chat, chatName, player, roomId } = context;
    const row = this.loadPlayer(context);
    const points = rules.pointsAvailable(row);
    if (!rules.SKILLS.includes(skill)) {
      this.reply(chat, chatName,
        `@${player.username}, you have ${points} to spend. Use !saloon train <${rules.SKILLS.join('|')}>`);
      return;
    }
    if (points === 0) {
      this.reply(chat, chatName, `@${player.username}, no points to spend yet. Each level gives you one.`);
      return;
    }
    repo.trainSkill(roomId, player.userId, skill);
    this.reply(chat, chatName, `@${player.username} trained ${skill} to ${row[skill] + 1}. ${points - 1} left to spend.`);
  }

  showTop({ chat, chatName, roomId }) {
    const top = repo.getLeaderboard(roomId, 5);
    this.reply(chat, chatName, top.length === 0
      ? 'Nobody is on the board yet. Chat to earn XP!'
      : `Top of the saloon: ${top.map((p, i) => `${i + 1}. ${p.username} (level ${rules.levelForXp(p.xp)})`).join(', ')}`);
  }

  startDuel(context, targetArgument) {
    const { chat, chatName, player, roomId } = context;
    const target = targetArgument ? repo.findPlayerByName(roomId, normalize(targetArgument)) : null;
    if (!target || target.user_id === player.userId) {
      this.reply(chat, chatName, `@${player.username}, name someone who has played here: !saloon duel @name`);
      return;
    }
    if (this.duels.has(roomId)) {
      this.reply(chat, chatName, `@${player.username}, wait for the current challenge to finish.`);
      return;
    }
    // Two messages: the challenge now and the result later
    if (!this.budget.reserve(roomId, chat.messages_per_minute)) {
      this.countDropped(roomId);
      return;
    }
    this.loadPlayer(context);
    const duel = { chatName, from: player, to: { userId: target.user_id, username: target.username } };
    duel.timer = this.schedule(() => this.endDuel(roomId, duel));
    this.duels.set(roomId, duel);
    repo.countDaily(roomId, 'events');
    this.reply(chat, chatName,
      `@${target.username}, @${player.username} challenges you to a duel! Type !saloon accept within 60 seconds.`);
  }

  /** Close a challenge nobody accepted. Says nothing. */
  endDuel(roomId, duel) {
    if (this.duels.get(roomId) !== duel) return false;
    clearTimeout(duel.timer);
    this.duels.delete(roomId);
    this.budget.release(roomId);
    return true;
  }

  acceptDuel({ chat, chatName, player, roomId }) {
    const duel = this.duels.get(roomId);
    if (!duel || duel.to.userId !== player.userId) return;
    this.endDuel(roomId, duel); // frees the reserved slot, used by the result below

    const { winner, loser } = repo.transaction(() => {
      const from = repo.addXp(roomId, duel.from.userId, duel.from.username, 0);
      const to = repo.addXp(roomId, duel.to.userId, duel.to.username, 0);
      const fromWins = rules.roll(rules.duelChance(from, to), this.random);
      const [won, lost] = fromWins ? [duel.from, duel.to] : [duel.to, duel.from];
      repo.recordDuel(roomId, won.userId, lost.userId);
      repo.setLastResult(roomId, won.userId, 'duel_won');
      repo.setLastResult(roomId, lost.userId, 'duel_lost');
      this.award(roomId, won, 'duelWin', 'duel');
      this.award(roomId, lost, 'duelLoss', 'duel');
      return { winner: won, loser: lost };
    });
    repo.countDaily(roomId, 'joiners', 2);
    this.reply(chat, chatName,
      `🔫 High noon... @${winner.username} outdraws @${loser.username}!${this.levelUps(roomId, [winner, loser])}`);
  }

  startHeist(context) {
    const { chat, chatName, player, roomId } = context;
    if (this.heists.has(roomId)) {
      this.joinHeist(context);
      return;
    }
    const waited = Date.now() - (this.lastHeist.get(roomId) ?? -Infinity);
    if (waited < HEIST_COOLDOWN_MS) {
      const minutes = Math.ceil((HEIST_COOLDOWN_MS - waited) / 60000);
      this.reply(chat, chatName, `@${player.username}, the law is watching the bank. Try again in ${minutes} min.`);
      return;
    }
    if (!this.budget.reserve(roomId, chat.messages_per_minute)) {
      this.countDropped(roomId);
      return;
    }
    const heist = { chatName, crew: new Map([[player.userId, player.username]]) };
    heist.timer = this.schedule(() => this.settleHeist(roomId, heist));
    this.heists.set(roomId, heist);
    this.lastHeist.set(roomId, Date.now());
    repo.countDaily(roomId, 'events');
    this.reply(chat, chatName,
      `💰 @${player.username} is planning a bank heist! Type !saloon join within 60 seconds.`);
  }

  /** Joining is silent; the result message covers everyone. */
  joinHeist({ player, roomId }) {
    this.heists.get(roomId)?.crew.set(player.userId, player.username);
  }

  settleHeist(roomId, heist) {
    if (this.heists.get(roomId) !== heist) return;
    clearTimeout(heist.timer);
    this.heists.delete(roomId);
    this.budget.release(roomId);

    const chat = this.activeChat(roomId, heist.chatName);
    if (!chat) return; // turned off or left while the crew was gathering

    const crew = [...heist.crew].map(([userId, username]) => ({ userId, username }));
    const won = repo.transaction(() => {
      const rows = crew.map((p) => repo.addXp(roomId, p.userId, p.username, 0));
      const success = rules.roll(rules.heistChance(rows), this.random);
      for (const member of crew) {
        this.award(roomId, member, success ? 'heistWin' : 'heistLoss', 'heist');
        repo.setLastResult(roomId, member.userId, success ? 'heist_won' : 'heist_lost');
      }
      return success;
    });
    repo.countDaily(roomId, 'joiners', crew.length);

    const names = crew.slice(0, 5).map((p) => `@${p.username}`).join(', ');
    const others = crew.length > 5 ? ` and ${crew.length - 5} more` : '';
    const outcome = won
      ? `💰 The heist worked! ${names}${others} got away with +${rules.XP.heistWin} XP each.`
      : `🚨 The sheriff was waiting! ${names}${others} got caught, but learned something: +${rules.XP.heistLoss} XP each.`;
    this.reply(chat, heist.chatName, outcome + this.levelUps(roomId, crew));
  }

  /** Text naming event players who levelled up since they last saw their level. */
  levelUps(roomId, players) {
    const raised = players.map((p) => repo.getPlayer(roomId, p.userId))
      .filter((row) => row && rules.levelForXp(row.xp) > row.last_level_seen)
      .slice(0, 5);
    if (raised.length === 0) return '';
    for (const row of raised) repo.markLevelSeen(roomId, row.user_id, rules.levelForXp(row.xp));
    return ` Level up: ${raised.map((row) => `${row.username} (${rules.levelForXp(row.xp)})`).join(', ')}.`;
  }

  /**
   * Send one themed message if the budget allows it. Does not wait for the send.
   * @returns {boolean} Whether the message was handed to the chat client
   */
  reply(chat, chatName, text) {
    if (!this.budget.take(chat.room_id, chat.messages_per_minute)) {
      this.countDropped(chat.room_id);
      return false;
    }
    const themed = this.chatClient.applyPersonality(chatName, text, 'saloon_response', { response: text, command: 'saloon' }, {
      name: 'saloon', owners: () => this.channelManager.getChannelsForChat(chatName)
    });
    Promise.resolve(this.chatClient.say(chatName, sanitizeMessage(themed, MAX_MESSAGE_LENGTH)))
      .catch((error) => logger.error('Failed to send a game message', { chatName, error: error.message }));
    return true;
  }

  countDropped(roomId) {
    logger.debug('Game message dropped, budget used up', { roomId });
    repo.countDaily(roomId, 'dropped');
  }

  /** Run an event callback later. An uncaught timer error would stop the bot. */
  schedule(callback) {
    return setTimeout(() => {
      try {
        callback();
      } catch (error) {
        logger.error('Game event failed', { error: error.message });
      }
    }, EVENT_WINDOW_MS);
  }

  /** Store a value, dropping the oldest entries once the map is large. */
  remember(map, key, value) {
    map.delete(key);
    map.set(key, value);
    if (map.size > MAX_TRACKED) map.delete(map.keys().next().value);
  }

  /** Cancel a chat's running events without saying anything. */
  cancelRoom(roomId) {
    const duel = this.duels.get(roomId);
    if (duel) this.endDuel(roomId, duel);
    const heist = this.heists.get(roomId);
    if (heist) {
      clearTimeout(heist.timer);
      this.heists.delete(roomId);
      this.budget.release(roomId);
    }
  }

  /** Stop every event. Safe to call twice. */
  shutdown() {
    this.stopped = true;
    for (const roomId of new Set([...this.duels.keys(), ...this.heists.keys()])) this.cancelRoom(roomId);
  }
}

module.exports = Game;
