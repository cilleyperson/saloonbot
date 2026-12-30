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
const predefinedRepo = require('../../src/database/repositories/predefined-settings-repo');
const repo = require('../../src/database/repositories/game-repo');
const authManager = require('../../src/bot/auth-manager');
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

describe('command themes', () => {
  const channelId = () => Number(base.split('/')[2]);
  const themes = () => Object.fromEntries(personalityRepo.getCommandThemes(channelId()));

  it('saves, clears and rejects a theme for !saloon', async () => {
    const res = await post(`${base}/command-theme`, { theme: '1' });
    expect(res.headers.location).toBe(base);
    for (const bad of [{ theme: '999' }, { theme: '1x' }, {}]) await post(`${base}/command-theme`, bad);
    expect(themes()).toEqual({ saloon: 1 });
    expect((await agent.get(base)).text).toMatch(/<option value="1" selected>Cowboy Saloon/);
    await post(`${base}/command-theme`, { theme: '' });
    expect(themes()).toEqual({});
  });

  it('saves a predefined command\'s theme with its other settings, or nothing', async () => {
    const url = `/channels/${channelId()}/predefined/ball`;
    const cooldown = () => predefinedRepo.getSettings(channelId(), 'ball').cooldown_seconds;
    await post(url, { cooldown_seconds: '7', chat_scope: 'all', theme: 'none' });
    expect(themes()).toEqual({ ball: null });
    await post(url, { cooldown_seconds: '9', chat_scope: 'all', theme: '999' });
    expect(cooldown()).toBe(7);
    await post(url, { cooldown_seconds: '8', chat_scope: 'all' }); // page opened before themes existed
    expect(cooldown()).toBe(8);
    expect(themes()).toEqual({ ball: null });

    const { id } = personalityRepo.createPack('<i>Pack</i>');
    await post(url, { cooldown_seconds: '8', chat_scope: 'all', theme: String(id) });
    for (const page of [url, `/channels/${channelId()}/predefined`]) {
      const { text } = await agent.get(page);
      expect(text).toContain('&lt;i&gt;Pack');
      expect(text).not.toContain('<i>Pack');
    }
    expect((await agent.get('/personality')).text).toContain('Active on 1 command<');
  });

  it('offers no theme for commands that never use one', async () => {
    const url = `/channels/${channelId()}/predefined/rpsstats`;
    expect((await agent.get(url)).text).not.toContain('name="theme"');
    await post(url, { cooldown_seconds: '5', chat_scope: 'all', theme: '1' });
    expect(themes()).not.toHaveProperty('rpsstats');
  });

  it('mutes a chat only through its own button, keeping its theme', async () => {
    await post(`${base}/friend/theme`, { pack_id: '1' });
    await post(`${base}/friend/mute-themes`, { muted: 'yes' });
    await post(`${base}/friend/mute-themes`);
    await post(`${base}/friend/theme`, { pack_id: '1' });
    expect(personalityRepo.isMuted('friend')).toBe(true);
    const page = await agent.get(`${base}/friend`);
    expect(page.text).toContain('All themes are turned off');
    expect(page.text).toMatch(/<option value="1" selected>/);
    await post(`${base}/friend/mute-themes`, { muted: 'no' });
    expect(personalityRepo.isMuted('friend')).toBe(false);
  });

  it('shows the mute on the settings page and keeps it when the channel is renamed', async () => {
    personalityRepo.setMuted('home', true);
    const settings = await agent.get(`/channels/${channelId()}/settings`);
    expect(settings.text).toContain('All themes are turned off');

    jest.spyOn(authManager, 'exchangeCode').mockResolvedValue({ accessToken: 'a', refreshToken: 'r', scope: [], expiresIn: 1 });
    jest.spyOn(authManager, 'getUserInfo').mockResolvedValue({ id: '1', login: 'newhome', display_name: 'New' });
    jest.spyOn(authManager, 'addChannelAuth').mockResolvedValue();
    jest.spyOn(authManager, 'getChannelAuthUrl').mockImplementation((state) => `/state/${state}`);
    const { headers } = await agent.get('/auth/channel');
    await agent.get(`/auth/callback?code=c&state=${headers.location.split('/').pop()}`);
    jest.restoreAllMocks();

    expect(channelRepo.findById(channelId()).twitch_username).toBe('newhome');
    expect(personalityRepo.isMuted('newhome')).toBe(true);
    expect(personalityRepo.isMuted('home')).toBe(false);
  });
});
