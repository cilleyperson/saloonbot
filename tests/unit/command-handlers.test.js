/**
 * Command handlers in chats the bot only joined: cooldowns and themes must not
 * leak between an owner's chats.
 */
const { initialize, close } = require('../../src/database/index');
const { initializeSchema } = require('../../src/database/schema');
const channelRepo = require('../../src/database/repositories/channel-repo');
const settingsRepo = require('../../src/database/repositories/settings-repo');
const commandRepo = require('../../src/database/repositories/command-repo');
const predefinedRepo = require('../../src/database/repositories/predefined-settings-repo');
const personalityRepo = require('../../src/database/repositories/personality-repo');
const triviaApi = require('../../src/services/trivia-api');
const CommandHandler = require('../../src/bot/handlers/command-handler');
const PredefinedCommandHandler = require('../../src/bot/handlers/predefined-command-handler');
const PersonalityChatClient = require('../../src/bot/personality-chat-client');

let raw;
let channel;
let manager;
let chat;
const msg = { channelId: '9', userInfo: { userId: 'u1', userName: 'mod', isMod: true } };

beforeEach(() => {
  initialize();
  initializeSchema();
  channel = channelRepo.create('1', 'home');
  settingsRepo.getSettings(channel.id);
  raw = { say: jest.fn().mockResolvedValue() };
  chat = new PersonalityChatClient(raw);
  manager = { getChannelsForChat: () => [{ channel }] };
});

afterEach(() => {
  jest.restoreAllMocks();
  close();
});

it('custom command cooldowns apply per chat', async () => {
  commandRepo.create(channel.id, 'hi', 'hello', 60);
  const handler = new CommandHandler(chat, manager);
  await handler.handle('#home', 'mod', '!hi', msg);
  await handler.handle('#friend', 'mod', '!hi', msg);
  await handler.handle('#friend', 'mod', '!hi', msg);
  expect(raw.say.mock.calls.map(([name]) => name)).toEqual(['home', 'friend']);
});

describe('built-in commands', () => {
  let handler;
  const enable = (name) => {
    const settings = predefinedRepo.getSettings(channel.id, name);
    predefinedRepo.update(settings.id, { is_enabled: true, cooldown_seconds: 60 });
  };

  beforeEach(() => { handler = new PredefinedCommandHandler(chat, manager); });

  it('cooldowns apply per chat', async () => {
    enable('ball');
    expect(await handler.handle('#home', 'mod', '!ball', msg)).toBe(true);
    expect(await handler.handle('#friend', 'mod', '!ball', msg)).toBe(true);
    expect(await handler.handle('#friend', 'mod', '!ball', msg)).toBe(false);
  });

  it('a joined chat\'s moderator changes only that chat\'s theme', async () => {
    enable('personality');
    await handler.handle('#friend', 'mod', '!personality cowboy saloon', msg);
    expect(personalityRepo.getActivePackForChat('friend')).toBe(1);
    expect(personalityRepo.getActivePackForChat('home')).toBeNull();
  });

  it('themed trivia always shows the question, once', async () => {
    enable('trivia');
    jest.spyOn(triviaApi, 'fetchQuestion').mockResolvedValue({
      question: 'What is 2+2?', correctAnswer: '4', allAnswers: ['4', '5'], category: 'Math', difficulty: 'Easy'
    });
    const shown = async (chatName, template) => {
      const pack = personalityRepo.createPack(`Pack ${chatName}`);
      personalityRepo.saveTemplates(pack.id, { trivia_question: [template] });
      personalityRepo.setActivePackForChat(chatName, pack.id);
      raw.say.mockClear();
      await handler.handle(`#${chatName}`, 'mod', '!trivia', msg);
      clearTimeout(handler.activeTrivia.get(chatName).timeout);
      return raw.say.mock.calls[0][1];
    };
    expect(await shown('a', 'Howdy! {category}')).toBe('Howdy! Math | What is 2+2?');
    expect(await shown('b', '{question} Partner?')).toBe('What is 2+2? Partner?');
    expect(await shown('c', 'Yee {original}')).toBe('Yee 🎯 TRIVIA TIME! What is 2+2?');
  });

  it('reports an RPS win, but not a loss', async () => {
    enable('rps');
    handler.onWin = jest.fn();
    jest.spyOn(Math, 'random').mockReturnValue(0.99); // bot throws scissors
    await handler.handle('#friend', 'mod', '!rps paper', msg);
    expect(handler.onWin).not.toHaveBeenCalled();
    await handler.handle('#home', 'mod', '!rps rock', msg);
    expect(handler.onWin).toHaveBeenCalledWith('home', msg, 'rps');
  });

  it('reports a trivia win, but not a wrong answer', async () => {
    handler.onWin = jest.fn();
    const state = { correctKey: 'A', correctAnswer: 'x', channelId: channel.id, participants: new Set() };
    handler.activeTrivia.set('friend', state);
    await handler.handle('#friend', 'other', 'B', { userInfo: { userId: 'u2' } });
    expect(handler.onWin).not.toHaveBeenCalled();
    await handler.handle('#friend', 'mod', 'a', msg);
    expect(handler.onWin).toHaveBeenCalledWith('friend', msg, 'trivia');
  });
});
