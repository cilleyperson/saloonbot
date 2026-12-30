/**
 * Themes per command: which pack a built-in command uses, muting a chat with
 * !personality off, and the Saloon RPG message type.
 */
const fs = require('fs');
const path = require('path');
const { initialize, close, getDb } = require('../../src/database/index');
const { initializeSchema } = require('../../src/database/schema');
const channelRepo = require('../../src/database/repositories/channel-repo');
const settingsRepo = require('../../src/database/repositories/settings-repo');
const predefinedRepo = require('../../src/database/repositories/predefined-settings-repo');
const personalityRepo = require('../../src/database/repositories/personality-repo');
const gameRepo = require('../../src/database/repositories/game-repo');
const triviaApi = require('../../src/services/trivia-api');
const PredefinedCommandHandler = require('../../src/bot/handlers/predefined-command-handler');
const PersonalityChatClient = require('../../src/bot/personality-chat-client');
const Game = require('../../src/game');

const COWBOY = 1;
const migration = fs.readFileSync(path.join(__dirname, '../../migrations/014_command_themes.sql'), 'utf8');

let raw;
let home;
let owners;
let handler;
let game;

const msg = (user = 'mod') => ({
  channelId: '900', sourceChannelId: null, userInfo: { userId: `id-${user}`, userName: user, isMod: true, isBroadcaster: false }
});
const run = async (text, chat = 'home', user = 'mod') => {
  raw.say.mockClear();
  await handler.handle(`#${chat}`, user, text, msg(user));
  return raw.say.mock.calls.map(([, sent]) => sent);
};
const saloon = (user, chat = 'home') => {
  raw.say.mockClear();
  game.onMessage(`#${chat}`, '!saloon', msg(user));
  return raw.say.mock.calls[0][1];
};
const pack = (name, templates) => {
  const { id } = personalityRepo.createPack(name);
  personalityRepo.saveTemplates(id, templates);
  return id;
};
const addOwner = (id, name) => {
  const channel = channelRepo.create(id, name);
  settingsRepo.getSettings(channel.id);
  enable(channel, 'ball');
  return channel;
};
const enable = (channel, name, cooldown = 0) =>
  predefinedRepo.update(predefinedRepo.getSettings(channel.id, name).id, { is_enabled: true, cooldown_seconds: cooldown });

beforeEach(() => {
  initialize();
  initializeSchema();
  raw = { say: jest.fn().mockResolvedValue(), currentNick: 'saloonbot' };
  home = addOwner('1', 'home');
  enable(home, 'personality');
  owners = [{ channel: home, isOwnChat: true }];
  const manager = { getChannelsForChat: () => owners };
  const chat = new PersonalityChatClient(raw);
  handler = new PredefinedCommandHandler(chat, manager);
  game = new Game(chat, manager);
  gameRepo.recordAgreement('900', 'home', 'admin');
});

afterEach(() => {
  game.shutdown();
  jest.restoreAllMocks();
  jest.useRealTimers();
  close();
});

describe('choosing the theme', () => {
  it('themes only !saloon, in every chat of the channel', async () => {
    personalityRepo.setCommandTheme(home.id, 'saloon', pack('West', { saloon_response: ['West: {response}'] }));
    expect(saloon('ann')).toMatch(/^West: /);
    expect(saloon('bob', 'friend')).toMatch(/^West: /);
    expect((await run('!ball'))[0]).toMatch(/^🎱 @mod/);
  });

  it.each(['home', 'friend'])('follows command, then chat, in %s', async (chat) => {
    const chatPack = pack('Chat', { '8ball_response': ['Chat: {response}'], saloon_response: ['Chat: {response}'] });
    const ballPack = pack('Ball', { '8ball_response': ['Ball: {response}'] });
    personalityRepo.setActivePackForChat(chat, chatPack);
    expect((await run('!ball', chat))[0]).toMatch(/^Chat: /);

    personalityRepo.setCommandTheme(home.id, 'ball', ballPack);
    expect((await run('!ball', chat))[0]).toMatch(/^Ball: /);
    expect(saloon('ann', chat)).toMatch(/^Chat: /);

    personalityRepo.setCommandTheme(home.id, 'ball', null);
    expect((await run('!ball', chat))[0]).toMatch(/^🎱 @mod/);

    personalityRepo.setCommandTheme(home.id, 'ball', undefined);
    expect((await run('!ball', chat))[0]).toMatch(/^Chat: /);
  });

  it('does not borrow from the chat when the command\'s pack has no template', async () => {
    personalityRepo.setActivePackForChat('home', COWBOY);
    personalityRepo.setCommandTheme(home.id, 'ball', pack('Empty', {}));
    expect((await run('!ball'))[0]).toMatch(/^🎱 @mod/);
  });

  it('uses the same channel\'s choice whatever the connection order or cooldown', async () => {
    const second = addOwner('2', 'second');
    const third = addOwner('3', 'third');
    enable(second, 'ball', 60);
    personalityRepo.setCommandTheme(second.id, 'ball', pack('Second', { '8ball_response': ['Second'] }));
    personalityRepo.setCommandTheme(third.id, 'ball', pack('Third', { '8ball_response': ['Third'] }));
    // home has no choice, so it is skipped
    const all = [home, second, third].map((channel) => ({ channel, isOwnChat: false }));
    owners = [all[1], all[2], all[0]];
    expect(await run('!ball', 'friend')).toEqual(['Second']);
    expect(await run('!ball', 'friend')).toEqual(['Second']); // second is on cooldown, third answers
    owners = [all[2], all[0], all[1]];
    expect(await run('!ball', 'friend')).toEqual(['Second']);

    owners = [all[1], { channel: third, isOwnChat: true }];
    expect(await run('!ball', 'third')).toEqual(['Third']);
  });

  it('sends the normal message when the lookup fails', async () => {
    jest.spyOn(personalityRepo, 'resolvePack').mockImplementation(() => { throw new Error('locked'); });
    expect((await run('!ball'))[0]).toMatch(/^🎱 @mod/);
  });

  it('themes the trivia question, winner and timeout', async () => {
    jest.useFakeTimers();
    enable(home, 'trivia');
    personalityRepo.setCommandTheme(home.id, 'trivia', pack('Quiz', {
      trivia_question: ['Quiz: {question}'], trivia_correct: ['Quiz won by {user}'], trivia_timeout: ['Quiz over']
    }));
    jest.spyOn(triviaApi, 'fetchQuestion').mockResolvedValue({
      question: '2+2?', correctAnswer: '4', allAnswers: ['4', '5'], category: 'Math', difficulty: 'Easy'
    });
    expect((await run('!trivia'))[0]).toBe('Quiz: 2+2?');
    expect(await run(handler.activeTrivia.get('home').correctKey, 'home', 'ann')).toEqual(['Quiz won by ann']);
    await run('!trivia');
    raw.say.mockClear();
    await jest.advanceTimersByTimeAsync(30000);
    expect(raw.say).toHaveBeenCalledWith('home', 'Quiz over');
  });

  it('forgets choices when the pack or channel is deleted', () => {
    const id = pack('Gone', {});
    personalityRepo.setCommandTheme(home.id, 'ball', id);
    personalityRepo.setCommandTheme(home.id, 'rps', null);
    expect(personalityRepo.getAllPacks().find((p) => p.id === id).active_command_count).toBe(1);
    personalityRepo.deletePack(id);
    expect(personalityRepo.getCommandThemes(home.id)).toEqual({ rps: null });
    getDb().prepare('DELETE FROM channels WHERE id = ?').run(home.id);
    expect(getDb().prepare('SELECT COUNT(*) AS n FROM command_themes').get().n).toBe(0);
  });
});

describe('!personality', () => {
  it.each(['home', 'friend'])('off mutes every theme in %s only, and on restores them', async (chat) => {
    const other = chat === 'home' ? 'friend' : 'home';
    personalityRepo.setActivePackForChat(chat, pack('Chat', { rps_result: ['Chat rps'] }));
    personalityRepo.setCommandTheme(home.id, 'ball', pack('Ball', { '8ball_response': ['Ball'] }));
    enable(home, 'rps');

    await run('!personality off', chat);
    expect((await run('!ball', chat))[0]).toMatch(/^🎱 @mod/);
    expect((await run('!rps rock', chat))[0]).not.toBe('Chat rps');
    expect((await run('!personality', chat))[0]).toContain('off in this chat');
    expect(await run('!ball', other)).toEqual(['Ball']);

    expect((await run('!personality on', chat))[0]).toContain('Chat');
    expect(await run('!ball', chat)).toEqual(['Ball']);
    expect(await run('!rps rock', chat)).toEqual(['Chat rps']);
  });

  it('choosing a pack also turns themes back on', async () => {
    await run('!personality off');
    await run('!personality cowboy saloon');
    expect(personalityRepo.isMuted('home')).toBe(false);
    expect(personalityRepo.getActivePackForChat('home')).toBe(COWBOY);
  });

  it('on explains when the chat has no theme of its own', async () => {
    await run('!personality off');
    expect((await run('!personality on'))[0]).toContain('has none of its own');
  });

  it('cannot be turned on by a viewer', async () => {
    await run('!personality off');
    const viewer = msg('ann');
    viewer.userInfo.isMod = false;
    await handler.handle('#home', 'ann', '!personality on', viewer);
    expect(personalityRepo.isMuted('home')).toBe(true);
  });
});

describe('Saloon RPG templates', () => {
  const reply = (templates) => {
    personalityRepo.setCommandTheme(home.id, 'saloon', pack(`P${Math.random()}`, templates));
    return new PersonalityChatClient(raw).applyPersonality('home', 'plain', 'saloon_response', { response: 'plain' }, {
      name: 'saloon', owners: () => owners
    });
  };

  it('fall back to custom command templates, then to the plain reply', () => {
    expect(reply({ saloon_response: ['S {response}'], command_response: ['C {response}'] })).toBe('S plain');
    expect(reply({ command_response: ['C {response}'] })).toBe('C plain');
    expect(reply({})).toBe('plain');
  });

  it('never hide the reply', () => {
    expect(reply({ saloon_response: ['Howdy!'] })).toBe('Howdy! plain');
    expect(reply({ saloon_response: ['Howdy {original}'] })).toBe('Howdy plain');
  });

  it('keep the longest reply to one message', () => {
    personalityRepo.setCommandTheme(home.id, 'saloon', COWBOY);
    game.reply(gameRepo.getChatByRoom('900'), 'home', 'x'.repeat(480));
    expect(raw.say.mock.calls[0][1].length).toBeLessThanOrEqual(480);
  });

  it('new packs start without them', () => {
    const { id } = personalityRepo.createPack('Fresh');
    expect(personalityRepo.getTemplatesByPack(id).saloon_response).toEqual([]);
  });
});

it('migration 014 can run again without duplicates or lost choices', () => {
  personalityRepo.setCommandTheme(home.id, 'ball', COWBOY);
  personalityRepo.setMuted('home', true);
  const count = () => personalityRepo.getTemplatesByPack(COWBOY).saloon_response.length;
  expect(count()).toBe(6);
  getDb().exec(migration);
  expect(count()).toBe(6);
  expect(personalityRepo.getCommandThemes(home.id)).toEqual({ ball: COWBOY });
  expect(personalityRepo.isMuted('home')).toBe(true);
});
