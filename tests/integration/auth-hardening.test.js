/**
 * Regression tests for the security review fixes: OAuth routes are admin-only,
 * 2FA guesses trigger lockout, credential posts are rate limited.
 */
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'saloonbot-test-'));
process.env.DATABASE_PATH = path.join(tmpDir, 'bot.db');
process.env.TOKEN_ENCRYPTION_KEY = 'ab'.repeat(32);
process.env.SESSION_SECRET = 'test-secret';

const bcrypt = require('bcrypt');
const ejs = require('ejs');
const request = require('supertest');
const { TOTP, Secret } = require('otpauth');
const { initialize, getDb } = require('../../src/database/index');
const { initializeSchema } = require('../../src/database/schema');
const channelRepo = require('../../src/database/repositories/channel-repo');
const adminUserRepo = require('../../src/database/repositories/admin-user-repo');
const totp = require('../../src/utils/totp');
const { createApp } = require('../../src/web/index');
const { isValidTwitchUrl } = require('../../src/services/stream-capture');

const PASSWORD = crypto.randomUUID();
let user;
let secret;
let channel;
let app;

const csrfFrom = (res) => res.text.match(/name="_csrf" value="([^"]+)"/)[1];
const validCode = () => new TOTP({ secret: Secret.fromBase32(secret) }).generate();

// Correct length and digits, but never accepted by the +/-1 window
const wrongCode = () => {
  const t = new TOTP({ secret: Secret.fromBase32(secret) });
  const accepted = [-30000, 0, 30000, 60000].map((d) => t.generate({ timestamp: Date.now() + d }));
  return ['000000', '111111', '222222', '333333', '444444'].find((c) => !accepted.includes(c));
};

async function passPassword(agent) {
  const page = await agent.get('/auth/login');
  const res = await agent.post('/auth/login').type('form')
    .send({ _csrf: csrfFrom(page), username: 'admin', password: PASSWORD });
  return { res, token: csrfFrom(page) };
}

beforeAll(async () => {
  initialize();
  await initializeSchema();
  channel = channelRepo.create('123', 'victim', 'Victim');
  user = adminUserRepo.create('admin', await bcrypt.hash(PASSWORD, 4));
  secret = totp.generateSecret();
});

beforeEach(() => {
  adminUserRepo.resetFailedAttempts(user.id);
  adminUserRepo.lockUser(user.id, new Date(0));
  adminUserRepo.storeTotpSecret(user.id, secret);
  adminUserRepo.enableTotp(user.id);
  app = createApp();
  // Limiters are keyed by IP; a distinct client per test keeps them independent
  app.set('trust proxy', true);
});

afterAll(() => {
  getDb().close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

const agentFrom = (ip) => request.agent(app).set('X-Forwarded-For', ip);

describe('Twitch OAuth routes require an admin session', () => {
  it.each(['/auth/bot', '/auth/channel', '/auth/callback?code=x&state=y'])('GET %s', async (url) => {
    const res = await agentFrom('10.0.0.1').get(url);
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/auth/login');
  });

  it('does not let an anonymous visitor revoke a channel', async () => {
    const agent = agentFrom('10.0.0.2');
    const page = await agent.get('/auth/login');
    const res = await agent.post(`/auth/channel/${channel.id}/revoke`).type('form')
      .send({ _csrf: csrfFrom(page) });
    expect(res.headers.location).toBe('/auth/login');
    expect(channelRepo.findById(channel.id).is_active).toBe(1);
  });

  it('still lets a logged-in admin start bot OAuth', async () => {
    const agent = agentFrom('10.0.0.3');
    const { token } = await passPassword(agent);
    const login = await agent.post('/auth/2fa').type('form').send({ _csrf: token, code: validCode() });
    expect(login.headers.location).toBe('/');
    const res = await agent.get('/auth/bot');
    expect(res.headers.location).toMatch(/^https:\/\/id\.twitch\.tv\/oauth2\/authorize/);
  });
});

describe('2FA lockout', () => {
  it('locks after 5 wrong codes, even when the password is re-entered between them', async () => {
    const agent = agentFrom('10.0.1.1');
    let { token } = await passPassword(agent);
    for (let i = 0; i < 3; i++) {
      await agent.post('/auth/2fa').type('form').send({ _csrf: token, code: wrongCode() });
    }
    expect(adminUserRepo.isLocked(adminUserRepo.findById(user.id))).toBe(false);

    ({ token } = await passPassword(agent));
    for (let i = 0; i < 2; i++) {
      await agent.post('/auth/2fa').type('form').send({ _csrf: token, code: wrongCode() });
    }
    expect(adminUserRepo.isLocked(adminUserRepo.findById(user.id))).toBe(true);
  });

  it('rejects a correct code while locked', async () => {
    const agent = agentFrom('10.0.1.2');
    const { token } = await passPassword(agent);
    adminUserRepo.lockUser(user.id, new Date(Date.now() + 60000));
    const res = await agent.post('/auth/2fa').type('form').send({ _csrf: token, code: validCode() });
    expect(res.headers.location).toBe('/auth/login');
    expect((await agent.get('/')).headers.location).toBe('/auth/login');
  });

  it('clears the counter after a complete login', async () => {
    const agent = agentFrom('10.0.1.3');
    const { token } = await passPassword(agent);
    await agent.post('/auth/2fa').type('form').send({ _csrf: token, code: wrongCode() });
    await agent.post('/auth/2fa').type('form').send({ _csrf: token, code: validCode() });
    expect(adminUserRepo.findById(user.id).failed_attempts).toBe(0);
  });
});

describe('Other hardening', () => {
  it('rate limits login submissions to 10 per window', async () => {
    const agent = agentFrom('10.0.2.1');
    const token = csrfFrom(await agent.get('/auth/login'));
    const statuses = [];
    for (let i = 0; i < 11; i++) {
      const res = await agent.post('/auth/login').type('form')
        .send({ _csrf: token, username: 'nobody', password: 'x' });
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 302)).toBe(true);
    expect(statuses[10]).toBe(429);
  });

  it('sets httpOnly and sameSite on the CSRF cookie', async () => {
    const res = await agentFrom('10.0.2.2').get('/auth/login');
    const cookie = res.headers['set-cookie'].find((c) => c.startsWith('_csrf='));
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it.each([
    ['https://www.twitch.tv/someone', true],
    ['https://video-weaver.lax03.hls.ttvnw.net/v1/playlist/x.m3u8', true],
    ['https://usher.ttvnw.net/api/channel/hls/x.m3u8', true],
    ['https://video-weaver.attacker.example/x.m3u8', false],
    ['https://usher.ttvnw.net.attacker.example/x', false],
    ['file://www.twitch.tv/etc/passwd', false]
  ])('isValidTwitchUrl(%s) is %s', (url, expected) => {
    expect(isValidTwitchUrl(url)).toBe(expected);
  });

  it('keeps rule text from closing the script tag on the detection page', async () => {
    const html = await ejs.renderFile(
      path.join(__dirname, '../../src/web/views/object-detection/channel.ejs'),
      {
        title: 't', csrfToken: 'c', isAuthenticated: true, user: null, flash: {}, channel,
        config: { is_enabled: 0 }, stats: {}, chatMemberships: [], categories: [],
        classesByCategory: {}, allClasses: [],
        rules: [{ id: 1, object_class: 'cat', min_confidence: 0.5, is_enabled: 1,
          message_template: '</script><script>alert(1)</script>' }]
      }
    );
    expect(html).not.toContain('<script>alert(1)');
    expect(html).toContain('\\u003c/script>');
  });
});
