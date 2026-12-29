/**
 * BotCore connects the game to chat notices and stops it on shutdown. Twurple
 * is mocked, so this covers our wiring and not Twitch's delivery.
 */
jest.mock('../../src/bot/auth-manager', () => ({
  initialize: jest.fn().mockResolvedValue(),
  isBotAuthenticated: () => true,
  getAuthProvider: () => ({}),
  setRecoveryHook: jest.fn(),
  shutdown: jest.fn()
}));
jest.mock('../../src/services/detection-orchestrator', () => ({ getOrchestrator: () => null }));

const { initialize, close } = require('../../src/database/index');
const { initializeSchema } = require('../../src/database/schema');
const repo = require('../../src/database/repositories/game-repo');
const botCore = require('../../src/bot');

const notice = { channelId: '900', userInfo: { userId: 'u1', userName: 'raider' } };
let chat;

beforeEach(async () => {
  initialize();
  initializeSchema();
  repo.recordAgreement('900', 'friend', 'admin');
  await botCore.initialize();
  chat = botCore.rawChatClient;
  botCore.channelManager.getChannelsForChat = () => [{ channel: { id: 1 } }];
});

afterEach(() => close());

const fire = (event, info = {}) => chat[event].mock.calls[0][0]('friend', 'someone', info, notice);

it.each(['onRaid', 'onSub', 'onResub'])('%s gives the sender XP without a message', (event) => {
  fire(event);
  expect(repo.getPlayer('900', 'u1')).toMatchObject({ username: 'raider', xp: 50 });
  expect(chat.say).not.toHaveBeenCalled();
});

it('credits the gifter once per bundle, never the recipient', () => {
  const info = { gifterUserId: 'g1', gifter: 'gus', userId: 'r1' };
  fire('onCommunitySub', info);
  fire('onSubGift', info);
  fire('onSubGift', { userId: 'r2' }); // anonymous
  expect(repo.getLeaderboard('900').map((p) => [p.username, p.xp])).toEqual([['gus', 50]]);
});

it('stops the game before closing chat', async () => {
  botCore.running = true;
  botCore.channelManager.disconnectAll = jest.fn(async () => { expect(botCore.game.stopped).toBe(true); });
  await botCore.stop();
  expect(botCore.channelManager.disconnectAll).toHaveBeenCalled();
});
