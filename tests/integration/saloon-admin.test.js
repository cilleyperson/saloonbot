/**
 * Saloon admin pages through the real Express stack: login, CSRF, agreement,
 * and player actions limited to the right chat. Twitch lookups are faked.
 */
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'saloonbot-test-'));
process.env.DATABASE_PATH = path.join(tmpDir, 'bot.db');

const bcrypt = require('bcrypt');
const request = require('supertest');
const { initialize, close } = require('../../src/database/index');
const { initializeSchema } = require('../../src/database/schema');
const channelRepo = require('../../src/database/repositories/channel-repo');
const membershipRepo = require('../../src/database/repositories/chat-membership-repo');
const adminUserRepo = require('../../src/database/repositories/admin-user-repo');
const personalityRepo = require('../../src/database/repositories/personality-repo');
const repo = require('../../src/database/repositories/game-repo');
const botCore = require('../../src/bot');
const { createApp } = require('../../src/web/index');

const PASSWORD = crypto.randomUUID();
const csrfFrom = (res) => res.text.match(/name="_csrf" value="([^"]+)"/)[1];
let app;
let agent;
let token;
let base;

const post = (url, body = {}) => agent.post(url).type('form').send({ _csrf: token, ...body });
const lookup = (result) => { botCore.apiClient = { users: { getUserByName: jest.fn(result) } }; };

beforeAll(async () => {
  initialize();
  initializeSchema();
  const channel = channelRepo.create('1', 'home', '<b>Home</b>');
  membershipRepo.create(channel.id, 'friend');
  adminUserRepo.create('admin', await bcrypt.hash(PASSWORD, 4));
  app = createApp();
  agent = request.agent(app);
  token = csrfFrom(await agent.get('/auth/login'));
  await agent.post('/auth/login').type('form').send({ _csrf: token, username: 'admin', password: PASSWORD });
  base = `/channels/${channel.id}/saloon`;
  token = csrfFrom(await agent.get(`${base}/friend`));
});

afterAll(() => {
  botCore.apiClient = null;
  close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

it('requires a login and a CSRF token', async () => {
  const anonymous = await request(app).get(`${base}/friend`);
  expect(anonymous.headers.location).toBe('/auth/login');
  const forged = await agent.post(`${base}/friend/agree`).type('form').send({ agreed: 'yes' });
  expect(forged.status).toBe(403);
  expect(repo.getChatByName('friend')).toBeNull();
});

it('stays off when the box is not ticked or the Twitch lookup fails', async () => {
  lookup(async () => ({ id: '900' }));
  await post(`${base}/friend/agree`);
  lookup(async () => { throw new Error('secret detail'); });
  await post(`${base}/friend/agree`, { agreed: 'yes' });
  const page = await agent.get(`${base}/friend`);
  expect(page.text).toContain('Could not look up this channel');
  expect(page.text).not.toContain('secret detail');
  lookup(async () => null);
  await post(`${base}/friend/agree`, { agreed: 'yes' });
  expect(repo.getChatByName('friend')).toBeNull();
});

it('records who confirmed the agreement and turns the game on', async () => {
  lookup(async () => ({ id: '900' }));
  await post(`${base}/friend/agree`, { agreed: 'yes' });
  expect(repo.getChatByRoom('900')).toMatchObject({ chat_name: 'friend', is_enabled: true, agreed_by: 'admin' });
});

it('refuses chats that are not connected to the channel', async () => {
  const res = await post(`${base}/stranger/agree`, { agreed: 'yes' });
  expect(res.headers.location).toBe(base);
  expect(repo.getChatByName('stranger')).toBeNull();
});

it('renders pages with escaped names', async () => {
  repo.addXp('900', 'u1', '<script>x</script>', 100);
  const page = await agent.get(`${base}/friend`);
  expect(page.status).toBe(200);
  expect(page.text).toContain('&lt;script&gt;x');
  expect(page.text).not.toContain('<script>x</script>');
  const list = await agent.get(base);
  expect(list.status).toBe(200);
  expect(list.text).not.toContain('<b>Home</b>');
});

it('resets and deletes players only in the chat shown', async () => {
  repo.recordAgreement('1', 'home', 'admin');
  await post(`${base}/home/players/u1/delete`);
  expect(repo.getPlayer('900', 'u1').xp).toBe(100);
  await post(`${base}/friend/players/u1/reset`);
  expect(repo.getPlayer('900', 'u1').xp).toBe(0);
  await post(`${base}/friend/players/u1/delete`);
  expect(repo.getPlayer('900', 'u1')).toBeNull();
});

it('saves the budget and theme, and rejects bad values', async () => {
  await post(`${base}/friend/budget`, { messages_per_minute: '10' });
  for (const bad of ['1', '21', '2.5', 'abc']) await post(`${base}/friend/budget`, { messages_per_minute: bad });
  expect(repo.getChatByRoom('900').messages_per_minute).toBe(10);
  await post(`${base}/friend/theme`, { pack_id: '1' });
  await post(`${base}/friend/theme`, { pack_id: '999' });
  expect(personalityRepo.getActivePackForChat('friend')).toBe(1);
});

it('cannot be turned back on after the agreement is withdrawn', async () => {
  await post(`${base}/friend/toggle`);
  expect(repo.getChatByRoom('900').is_enabled).toBe(false);
  await post(`${base}/friend/withdraw`);
  await post(`${base}/friend/toggle`);
  expect(repo.getChatByRoom('900')).toMatchObject({ is_enabled: false, agreed_at: null });
});
