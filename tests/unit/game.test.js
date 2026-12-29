/**
 * Saloon RPG: rules, message budget, and the game engine against a real
 * database. Chat is faked, so these do not prove that Twitch delivers raid and
 * gift notices to a chat the bot only joined.
 */
const { initialize, getDb, close } = require('../../src/database/index');
const schema = require('../../src/database/schema');
const fs = require('fs');
const path = require('path');
const channelRepo = require('../../src/database/repositories/channel-repo');
const personalityRepo = require('../../src/database/repositories/personality-repo');
const settingsRepo = require('../../src/database/repositories/settings-repo');
const repo = require('../../src/database/repositories/game-repo');
const rules = require('../../src/game/rules');
const MessageBudget = require('../../src/game/message-budget');
const Game = require('../../src/game');
const PersonalityChatClient = require('../../src/bot/personality-chat-client');
const EventHandler = require('../../src/bot/event-handler');

const ROOM = '900';
const CHAT = 'friend';
const migration = fs.readFileSync(path.join(__dirname, '../../migrations/013_saloon_rpg.sql'), 'utf8');

let raw;
let owners;
let random;
let game;

const player = (name, extra = {}) => ({ userId: `id-${name}`, userName: name, isMod: false, isBroadcaster: false, ...extra });
const message = (name, extra = {}, user = {}) => ({ channelId: ROOM, sourceChannelId: null, userInfo: player(name, user), ...extra });
const type = (name, text, extra, user) => game.onMessage(`#${CHAT}`, text, message(name, extra, user));
const sent = () => raw.say.mock.calls.map(([, text]) => text);
const xpOf = (name, room = ROOM) => repo.getPlayer(room, `id-${name}`)?.xp;
const seed = (name, fields = {}) => {
  repo.addXp(ROOM, `id-${name}`, name, fields.xp || 0);
  for (const [key, value] of Object.entries(fields)) {
    getDb().prepare(`UPDATE game_players SET ${key} = ? WHERE room_id = ? AND user_id = ?`).run(value, ROOM, `id-${name}`);
  }
};

beforeEach(() => {
  jest.useFakeTimers();
  initialize();
  schema.initializeSchema();
  raw = { say: jest.fn().mockResolvedValue(), currentNick: 'saloonbot' };
  owners = [{ channel: { id: 1 } }];
  random = jest.fn(() => 0);
  game = new Game(new PersonalityChatClient(raw), { getChannelsForChat: () => owners }, { random });
  repo.recordAgreement(ROOM, CHAT, 'admin');
});

afterEach(() => {
  game.shutdown();
  jest.useRealTimers();
  close();
});

describe('rules', () => {
  it('uses the planned level curve', () => {
    expect([1, 2, 3, 10].map(rules.xpForLevel)).toEqual([0, 100, 300, 4500]);
    expect([0, 99, 100, 299, 300].map(rules.levelForXp)).toEqual([1, 1, 2, 2, 3]);
    expect(rules.levelForXp(1e9)).toBe(50);
  });

  it('keeps odds inside their limits', () => {
    const weak = { class: null, grit: 0, aim: 0, luck: 0, charm: 0 };
    const strong = { class: 'gunslinger', grit: 49, aim: 49, luck: 49, charm: 49 };
    expect(rules.duelChance(weak, weak)).toBe(0.5);
    expect(rules.duelChance(strong, weak)).toBe(0.8);
    expect(rules.duelChance(weak, strong)).toBe(0.2);
    expect(rules.heistChance([weak])).toBeCloseTo(0.3);
    expect(rules.heistChance(Array(100).fill(strong))).toBe(0.9);
  });

  it('gives one point per level, less what was spent', () => {
    expect(rules.pointsAvailable({ xp: 300, grit: 1, aim: 0, luck: 0, charm: 0 })).toBe(1);
  });
});

describe('message budget', () => {
  it('limits each room and all rooms together, counting reserved results', () => {
    const budget = new MessageBudget();
    expect([1, 2, 3].map(() => budget.take('a', 2))).toEqual([true, true, false]);
    expect(budget.reserve('b', 6)).toBe(true);
    expect([1, 2, 3, 4, 5, 6].map(() => budget.take('b', 20))).toEqual([true, true, true, true, true, false]);
    budget.release('b');
    expect(budget.take('b', 20)).toBe(true);
    expect(budget.take('c', 20)).toBe(false);
    jest.advanceTimersByTime(30000);
    expect(budget.take('c', 20)).toBe(true);
  });
});

describe('XP', () => {
  it('is silent and limited to once a minute', () => {
    expect(type('ann', 'hello')).toBe(false);
    type('ann', 'more');
    expect(xpOf('ann')).toBe(15);
    jest.advanceTimersByTime(60000);
    type('ann', 'again');
    expect(xpOf('ann')).toBe(30);
    expect(sent()).toEqual([]);
  });

  it('ignores commands, counters, repeats and bots', () => {
    type('ann', '!rps rock');
    type('ann', 'deaths++');
    type('nightbot', 'follow me');
    type('saloonbot', 'hi');
    expect(repo.countPlayers(ROOM)).toBe(0);
    type('ann', 'Hello');
    jest.advanceTimersByTime(60000);
    type('ann', 'hello');
    expect(xpOf('ann')).toBe(15);
  });

  it('ignores Shared Chat copies but not originals that carry the tag', () => {
    type('ann', 'hello', { sourceChannelId: '111' });
    type('ann', '!saloon heist', { sourceChannelId: '111' });
    game.awardFromMessage(CHAT, message('ann', { sourceChannelId: '111' }), 'rps');
    expect(xpOf('ann')).toBeUndefined();
    expect(sent()).toEqual([]);
    type('ann', 'hello', { sourceChannelId: ROOM });
    expect(xpOf('ann')).toBe(15);
  });

  it('awards once when two owners share a chat', () => {
    owners.push({ channel: { id: 2 } });
    type('ann', 'hello');
    expect(xpOf('ann')).toBe(15);
  });

  it('keeps progress separate per channel', () => {
    repo.recordAgreement('901', 'other', 'admin');
    type('ann', 'hello');
    game.onMessage('#other', 'hello', message('ann', { channelId: '901' }));
    expect([xpOf('ann'), xpOf('ann', '901')]).toEqual([15, 15]);
  });

  it('ignores messages without a room, user or text', () => {
    expect(type('ann', '')).toBe(false);
    expect(type('ann', 'hi', { channelId: null })).toBe(false);
    expect(game.onMessage(CHAT, 'hi', { channelId: ROOM })).toBe(false);
    expect(repo.countPlayers(ROOM)).toBe(0);
  });

  it('counts a gift bundle once', () => {
    const gifter = { userId: 'id-gus', username: 'Gus' };
    for (let i = 0; i < 6; i++) game.awardFromMessage(CHAT, message('ignored'), 'gift', gifter);
    expect(xpOf('gus')).toBe(50);
    expect(repo.countPlayers(ROOM)).toBe(1);
  });
});

describe('permission', () => {
  const expectClosed = () => {
    expect(type('ann', '!saloon me')).toBe(false);
    type('ann', 'hello');
    expect(repo.countPlayers(ROOM)).toBe(0);
  };

  it('does nothing without an agreement, and nobody can turn it on from chat', () => {
    repo.withdrawAgreement(ROOM);
    expect(type('friend', '!saloon on', {}, { isBroadcaster: true })).toBe(false);
    expectClosed();
    expect(sent()).toEqual([]);
  });

  it('does nothing in an unknown room or once the last owner disconnects', () => {
    expect(game.onMessage('#x', '!saloon me', message('ann', { channelId: '1' }))).toBe(false);
    owners = [];
    expectClosed();
    expect(sent()).toEqual([]);
  });

  it('lets a moderator turn it off and on, but not a viewer', () => {
    type('ann', '!saloon off');
    expect(repo.getChatByRoom(ROOM).is_enabled).toBe(true);
    type('mod', '!saloon off', {}, { isMod: true });
    expect(repo.getChatByRoom(ROOM)).toMatchObject({ is_enabled: false, agreed_by: 'admin' });
    type('mod', '!saloon on', {}, { isMod: true });
    expect(repo.getChatByRoom(ROOM).is_enabled).toBe(true);
  });

  it('withdraws the agreement when the streamer turns it off', () => {
    type('friend', '!saloon off', {}, { isBroadcaster: true });
    expect(repo.getChatByRoom(ROOM)).toMatchObject({ is_enabled: false, agreed_at: null });
    expect(repo.setEnabled(ROOM, true)).toBe(false);
  });
});

describe('characters', () => {
  it('picks a class, spends points, and refuses more than earned', () => {
    seed('ann', { xp: 100 });
    type('ann', '!saloon class Doc');
    jest.advanceTimersByTime(5000);
    type('ann', '!saloon train aim');
    jest.advanceTimersByTime(5000);
    type('ann', '!saloon train aim');
    expect(repo.getPlayer(ROOM, 'id-ann')).toMatchObject({ class: 'doc', aim: 1 });
    expect(sent()[2]).toContain('no points');
  });

  it.each(['constructor', '__proto__', 'grit; DROP TABLE x'])('rejects %s as a class or skill', (word) => {
    seed('ann', { xp: 300 });
    type('ann', `!saloon class ${word}`);
    jest.advanceTimersByTime(5000);
    type('ann', `!saloon train ${word}`);
    expect(repo.getPlayer(ROOM, 'id-ann')).toMatchObject({ class: null, grit: 0 });
  });

  it('shows a level-up once, only when asked', () => {
    seed('ann', { xp: 100, last_result: 'heist_won' });
    type('ann', '!saloon me');
    jest.advanceTimersByTime(5000);
    type('ann', '!saloon me');
    expect(sent()[0]).toMatch(/Level up.*level 2.*last: pulled off a heist/);
    expect(sent()[1]).not.toContain('Level up');
  });

  it('limits each chatter to one command every 5 seconds', () => {
    type('ann', '!saloon top');
    type('ann', '!saloon top');
    expect(sent()).toHaveLength(1);
  });
});

describe('duels', () => {
  beforeEach(() => { seed('ann'); seed('bob'); });

  it('settles once, even when accepted twice', () => {
    type('ann', '!saloon duel @Bob');
    type('bob', '!saloon accept');
    jest.advanceTimersByTime(5000);
    type('bob', '!saloon accept');
    expect(sent()).toHaveLength(2);
    expect(repo.getPlayer(ROOM, 'id-ann')).toMatchObject({ duels_won: 1, xp: 15 });
    expect(repo.getPlayer(ROOM, 'id-bob')).toMatchObject({ duels_lost: 1, xp: 5 });
  });

  it('only the challenged player can accept, within 60 seconds', () => {
    type('ann', '!saloon duel bob');
    type('cat', '!saloon accept');
    jest.advanceTimersByTime(60000);
    type('bob', '!saloon accept');
    expect(sent()).toHaveLength(1);
    expect(repo.getPlayer(ROOM, 'id-bob').duels_lost).toBe(0);
  });

  it('refuses yourself and strangers', () => {
    type('ann', '!saloon duel ann');
    type('bob', '!saloon duel nobody');
    expect(game.duels.size).toBe(0);
  });
});

describe('heists', () => {
  it('collects a crew silently and sends one result', () => {
    type('ann', '!saloon heist');
    type('bob', '!saloon join');
    type('bob', '!saloon join');
    expect(sent()).toHaveLength(1);
    jest.advanceTimersByTime(60000);
    expect(sent()).toHaveLength(2);
    expect(sent()[1]).toContain('@ann, @bob got away');
    expect([xpOf('ann'), xpOf('bob')]).toEqual([40, 40]);
  });

  it('fails when the roll is bad, and enforces the cooldown', () => {
    random.mockReturnValue(0.99);
    type('ann', '!saloon heist');
    jest.advanceTimersByTime(60000);
    expect(xpOf('ann')).toBe(10);
    type('ann', '!saloon heist');
    expect(sent()[2]).toContain('Try again in 9 min');
    jest.advanceTimersByTime(540000);
    type('ann', '!saloon heist');
    expect(game.heists.size).toBe(1);
  });

  it('ignores a late join', () => {
    type('ann', '!saloon heist');
    jest.advanceTimersByTime(60000);
    type('bob', '!saloon join');
    expect(xpOf('bob')).toBeUndefined();
  });

  it.each([
    ['turned off by a moderator', () => type('mod', '!saloon off', {}, { isMod: true }), 2],
    ['shut down', () => { game.shutdown(); game.shutdown(); }, 1],
    ['left by its owner', () => { owners = []; }, 1]
  ])('sends no result when %s mid-heist', (_name, stop, messages) => {
    type('ann', '!saloon heist');
    stop();
    jest.advanceTimersByTime(120000);
    expect(sent()).toHaveLength(messages);
    expect(xpOf('ann') || 0).toBe(0);
  });

  it('still settles when sending never finishes or fails', async () => {
    raw.say.mockReturnValueOnce(new Promise(() => {})).mockRejectedValueOnce(new Error('offline'));
    type('ann', '!saloon heist');
    jest.advanceTimersByTime(60000);
    await Promise.resolve();
    expect(xpOf('ann')).toBe(40);
    expect(game.heists.size).toBe(0);
  });

  it('keeps its result slot when chat uses up the budget', () => {
    type('ann', '!saloon heist');
    for (let i = 0; i < 8; i++) type(`viewer${i}`, '!saloon top');
    expect(sent()).toHaveLength(5); // 6 a minute, one held for the result
    expect(repo.getDaily(ROOM)[0].dropped).toBe(4);
    jest.advanceTimersByTime(59999);
    jest.advanceTimersByTime(1);
    expect(sent()).toHaveLength(6);
  });
});

describe('normal commands', () => {
  it('still run when the game database fails', async () => {
    const handler = new EventHandler();
    const commandHandler = { handle: jest.fn() };
    handler.setHandlers({ commandHandler, game });
    getDb().exec('DROP TABLE game_daily');
    await handler.onChatMessage(`#${CHAT}`, 'ann', 'hello', message('ann'));
    expect(commandHandler.handle).toHaveBeenCalledTimes(1);
  });

  it('get !saloon when the game is off, but not when it is on', async () => {
    const handler = new EventHandler();
    const commandHandler = { handle: jest.fn() };
    handler.setHandlers({ commandHandler, game });
    await handler.onChatMessage(`#${CHAT}`, 'ann', '!saloon', message('ann'));
    expect(commandHandler.handle).not.toHaveBeenCalled();
    repo.withdrawAgreement(ROOM);
    await handler.onChatMessage(`#${CHAT}`, 'ann', '!saloon', message('ann'));
    expect(commandHandler.handle).toHaveBeenCalledTimes(1);
  });
});

describe('themes', () => {
  it('gives a joined chat its own theme and replies in that chat', () => {
    const home = channelRepo.create('1', 'Home');
    settingsRepo.getSettings(home.id);
    personalityRepo.setActivePackForChat(CHAT, 1);
    expect(personalityRepo.getActivePackForChat(CHAT)).toBe(1);
    expect(personalityRepo.getActivePackForChat('home')).toBeNull();

    personalityRepo.setActivePackForChat('home', 1);
    personalityRepo.setActivePackForChat(CHAT, null);
    expect(personalityRepo.getActivePackForChat('home')).toBe(1);
    expect(personalityRepo.getActivePackForChat(CHAT)).toBeNull();

    type('ann', '!saloon top');
    expect(raw.say.mock.calls[0][0]).toBe(CHAT);
  });

  it('forgets a deleted theme', () => {
    personalityRepo.setActivePackForChat(CHAT, 1);
    personalityRepo.deletePack(1);
    expect(personalityRepo.getActivePackForChat(CHAT)).toBeNull();
  });
});

describe('migration 013', () => {
  it('can run again without losing data', () => {
    type('ann', 'hello');
    expect(() => getDb().exec(migration)).not.toThrow();
    expect(xpOf('ann')).toBe(15);
  });
});
