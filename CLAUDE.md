# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Twitch chatbot called "Saloon Bot" built with Node.js and the Twurple library (v8.x). The bot supports multiple Twitch channels with per-channel configuration, custom commands with emoji support, counters, predefined commands (Magic 8 Ball, Dad Jokes, Dictionary, Rock Paper Scissors, Trivia, Random Facts, Advice, Horoscope, Personality, Bot Commands List), a chat game (Saloon RPG), per-chat personality packs, and automatic notifications. Features a secure web-based admin interface with authentication, two-factor authentication (TOTP), token encryption, CSRF protection, and HTTPS support.

## Commands

```bash
# Install dependencies
npm install

# Run the bot (production)
npm start

# Run with file watching (development)
npm run dev

# Run tests
npm test

# Run tests with watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage

# Generate SSL certificates for HTTPS
npm run generate-certs

# Create admin user (required for web interface)
npm run create-admin

# Migrate existing tokens to encrypted format
node scripts/migrate-tokens.js
node scripts/migrate-tokens.js --dry-run  # Preview only

# Download YOLO model for object detection
node scripts/download-yolo-model.js
node scripts/download-yolo-model.js --model yolov8s  # Larger model

# Backfill Twitch user IDs for existing auth entries
node scripts/migrate-auth-twitch-ids.js

# Docker (development)
cd docker && docker compose -f docker-compose.dev.yml up -d

# Docker (production)
cd docker && docker compose up -d
```

## Project Structure

```
saloonbot/
├── index.js                 # Application entry point
├── package.json             # Dependencies and scripts
├── .env.example             # Environment template
├── CLAUDE.md                # AI assistant context (this file)
├── README.md                # User documentation
├── DESIGN.md                # Admin UI design system
├── GEMINI.md                # Context for Gemini
├── LICENSE                  # GPL-3.0 license
│
├── src/
│   ├── bot/                    # Bot core functionality
│   │   ├── index.js           # BotCore class - main bot lifecycle
│   │   ├── auth-manager.js    # OAuth and token management
│   │   ├── channel-manager.js # Multi-channel connection handling
│   │   ├── event-handler.js   # Event routing
│   │   ├── personality-chat-client.js # ChatClient wrapper that applies themes
│   │   └── handlers/
│   │       ├── command-handler.js           # !commands and word++ counters
│   │       ├── predefined-command-handler.js # Predefined commands
│   │       ├── raid-handler.js              # Raid shoutout logic
│   │       └── sub-handler.js               # Subscription notifications
│   │
│   ├── game/                   # Saloon RPG (!saloon), driven by chat only
│   │   ├── index.js           # Game class: XP, commands, duels, heists
│   │   ├── rules.js           # Pure rules: levels, classes, odds, XP values
│   │   └── message-budget.js  # Per-chat and global message limits
│   │
│   ├── constants/
│   │   └── yolo-classes.js    # YOLO object class names
│   │
│   ├── config/
│   │   └── index.js           # Configuration loader with validation
│   │
│   ├── database/
│   │   ├── index.js           # SQLite connection (better-sqlite3)
│   │   ├── schema.js          # Table creation and migrations
│   │   └── repositories/      # Data access layer (17 repos)
│   │       ├── admin-user-repo.js    # Admin user authentication
│   │       ├── auth-repo.js          # OAuth tokens (encrypted)
│   │       ├── channel-repo.js
│   │       ├── chat-membership-repo.js
│   │       ├── command-repo.js
│   │       ├── command-responses-repo.js  # Multi-response command support
│   │       ├── counter-repo.js
│   │       ├── dictionary-repo.js
│   │       ├── game-repo.js               # Saloon RPG chats, players, daily counts
│   │       ├── horoscope-repo.js          # Horoscope cache
│   │       ├── magic-8ball-repo.js
│   │       ├── object-detection-repo.js   # Object detection configs and logs
│   │       ├── personality-repo.js        # Personality packs and per-chat themes
│   │       ├── predefined-settings-repo.js
│   │       ├── rps-stats-repo.js
│   │       ├── settings-repo.js
│   │       └── trivia-stats-repo.js       # Trivia game statistics
│   │
│   ├── services/               # Services (11 total: 6 API + 5 detection)
│   │   ├── advice-api.js      # zenquotes.io integration (quotes/advice)
│   │   ├── dadjoke-api.js     # icanhazdadjoke.com integration
│   │   ├── dictionary-api.js  # FreeDictionaryAPI.com, Datamuse backup
│   │   ├── horoscope-api.js   # horoscope.com page, cached daily
│   │   ├── randomfact-api.js  # uselessfacts.jsph.pl integration
│   │   ├── trivia-api.js      # Open Trivia Database integration
│   │   ├── stream-status.js   # Twitch live status checks
│   │   ├── stream-capture.js  # HLS stream frame capture (FFmpeg)
│   │   ├── yolo-detection.js  # YOLOv8 ONNX inference service
│   │   ├── detection-orchestrator.js  # Multi-channel detection manager
│   │   └── detection-pipeline.js      # Stream→Detection→Chat pipeline
│   │
│   ├── utils/
│   │   ├── alert.js           # Operator alerts (Discord webhook), deduped, non-throwing
│   │   ├── api-client.js      # External API wrapper with timeout
│   │   ├── crypto.js          # AES-256-GCM token encryption
│   │   ├── logger.js          # Winston logger with sensitive data redaction
│   │   ├── message-splitter.js # Twitch message length splitting
│   │   ├── template.js        # Message template formatting
│   │   └── totp.js            # TOTP utilities for two-factor auth
│   │
│   └── web/
│       ├── index.js           # Express app setup with security middleware
│       ├── middleware/        # Express middleware
│       │   └── auth.js        # Authentication (requireAuth, setLocals)
│       ├── routes/            # HTTP route handlers (12 routes)
│       │   ├── auth.js        # Twitch OAuth routes
│       │   ├── channels.js
│       │   ├── chat-memberships.js
│       │   ├── commands.js    # Includes bulk import with multer
│       │   ├── counters.js
│       │   ├── dashboard.js
│       │   ├── login.js       # Admin login/logout with 2FA
│       │   ├── object-detection.js  # Stream detection management
│       │   ├── personality.js # Personality pack editor, import, export
│       │   ├── predefined-commands.js
│       │   ├── saloon.js      # Saloon RPG admin (agreement, players, theme)
│       │   └── two-factor.js  # 2FA setup and management
│       └── views/             # EJS templates for admin UI
│           ├── layout.ejs
│           ├── login.ejs
│           ├── 2fa-challenge.ejs  # 2FA verification during login
│           ├── dashboard.ejs
│           ├── error.ejs
│           ├── account/       # Account security settings
│           │   ├── security.ejs
│           │   ├── 2fa-backup-codes.ejs
│           │   ├── 2fa-setup.ejs
│           │   └── 2fa-verify-action.ejs
│           ├── channels/
│           ├── chat-memberships/
│           ├── commands/
│           ├── counters/
│           ├── object-detection/  # Detection admin views
│           │   ├── index.ejs      # Overview and status
│           │   ├── channel.ejs    # Per-channel config
│           │   └── logs.ejs       # Detection history
│           ├── personality/
│           ├── predefined-commands/
│           └── saloon/        # Saloon RPG pages
│
├── migrations/                # Database migrations (14 migrations)
│   ├── 001_initial_schema.sql
│   ├── 002_chat_scope.sql
│   ├── 003_predefined_commands.sql
│   ├── 004_command_responses.sql
│   ├── 005_emoji_support.sql
│   ├── 006_trivia_stats.sql
│   ├── 007_admin_users.sql    # Admin authentication
│   ├── 008_two_factor_auth.sql # TOTP and backup codes
│   ├── 009_horoscope_cache.sql # Horoscope response cache
│   ├── 010_object_detection.sql # Stream object detection
│   ├── 011_auth_twitch_id.sql # Twitch user IDs on auth rows
│   ├── 012_personality_packs.sql # Personality pack schema
│   ├── 013_saloon_rpg.sql     # Saloon RPG and per-chat themes
│   └── 014_command_themes.sql # Themes per command, muted chats
│
├── docker/                    # Docker configuration
│   ├── Dockerfile            # Non-root user, security hardened
│   ├── docker-compose.yml    # Production with security_opt
│   └── docker-compose.dev.yml
│
├── scripts/                   # Utility scripts
│   ├── generate-certs.sh     # Generate self-signed SSL certificates
│   ├── create-admin.js       # Create admin user (interactive)
│   ├── migrate-tokens.js     # Encrypt existing OAuth tokens
│   ├── download-yolo-model.js # Download YOLOv8 ONNX model
│   └── migrate-auth-twitch-ids.js # Backfill Twitch user IDs
│
├── models/                    # ML model files (gitignored)
│   ├── README.md             # Model download instructions
│   └── yolov8n.onnx          # YOLOv8 nano model (download required)
│
├── public/                    # Static web assets
│   ├── css/style.css
│   ├── images/              # Logo and icons
│   └── js/                  # Theme, navigation, toasts
│
├── data/                      # Runtime data (gitignored)
│   └── bot.db                # SQLite database
│
├── certs/                     # SSL certificates (gitignored)
│   ├── server.key
│   └── server.crt
│
├── tests/                     # Jest test suite
│   ├── setup.js              # Test configuration
│   ├── __mocks__/twurple.js  # Fake Twitch clients
│   ├── unit/                 # Handlers, game, services, utilities
│   └── integration/          # Admin login, 2FA, auth recovery, Saloon RPG pages
│
└── docs/                      # Documentation
    ├── saloon-rpg.md         # Saloon RPG guide and rules
    ├── personality-packs.md  # Personality packs guide
    ├── reliability/          # Auth-resilience + CI/security docs (Diataxis)
    └── (others)              # Historical plans and reviews, not current behavior
```

## Architecture

### Twurple Integration

The project uses **Twurple** (https://twurple.js.org/), the modern Twitch API library:

- `@twurple/auth` - Authentication with RefreshingAuthProvider (multi-user, automatic token refresh)
- `@twurple/api` - Twitch API client
- `@twurple/chat` - Chat client for sending messages
- `@twurple/eventsub-ws` - WebSocket EventSub for real-time events

### Multi-User Auth Provider Architecture

The bot uses a **single multi-user RefreshingAuthProvider** that manages tokens for both the bot account and all connected channels. This is critical for EventSub subscriptions to work correctly:

```
┌─────────────────────────────────────────────────────────┐
│                   AuthManager                            │
│  ┌─────────────────────────────────────────────────────┐│
│  │ authProvider (RefreshingAuthProvider)               ││
│  │   ├── User 'BOT_TWITCH_ID' -> Bot tokens (chat)    ││
│  │   ├── User 'CHANNEL_1_ID'  -> Channel 1 tokens     ││
│  │   └── User 'CHANNEL_2_ID'  -> Channel 2 tokens     ││
│  └─────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────┘
```

All tokens are registered with their actual **Twitch user ID** (not empty string). When EventSub creates subscriptions for a channel, it calls `getAccessTokenForUser(twitchId)` which finds the correct token in the shared provider.

### Key Classes

- **BotCore** (`src/bot/index.js`) - Main singleton managing all bot operations
- **AuthManager** (`src/bot/auth-manager.js`) - Multi-user OAuth with self-healing token refresh: proactive expiry sweep, per-user singleflight-locked `recoverUser`, permanent-vs-transient failure classification, and an auth-health surface. See [docs/reliability/](docs/reliability/).
- **ChannelManager** (`src/bot/channel-manager.js`) - Channel lifecycle, EventSub, and multi-chat support; chat-membership health (`getMembershipHealth`), reconnect rejoin (`rejoinMissing`), and EventSub re-subscription on token recovery
- **EventHandler** (`src/bot/event-handler.js`) - Routes events to appropriate handlers
- **CommandHandler** (`src/bot/handlers/command-handler.js`) - Custom commands and counters
- **PredefinedCommandHandler** (`src/bot/handlers/predefined-command-handler.js`) - Built-in commands
- **PersonalityChatClient** (`src/bot/personality-chat-client.js`) - Wraps the ChatClient. Use `sayAs()` for themed messages and `say()` for plain ones
- **Game** (`src/game/index.js`) - Saloon RPG
- **DetectionOrchestrator** (`src/services/detection-orchestrator.js`) - Multi-channel detection manager
- **DetectionPipeline** (`src/services/detection-pipeline.js`) - Stream→Detection→Chat pipeline

### Saloon RPG

`Game` (`src/game/index.js`) sees each message before the command handlers and must keep these rules:
- It needs only chat, never channel OAuth or EventSub, so it works in joined chats.
- It runs only when the admin has recorded the streamer's agreement (`game_chats.agreed_at`), the game is on, and an active owner channel is connected.
- It speaks only in reply to a chatter, through `MessageBudget`. XP and level-ups are silent.
- State is saved before sending, and sends are never awaited.
- Rooms and players are keyed by Twitch ID. Shared Chat copies are ignored.

Player-facing rules, limits and admin steps are in [docs/saloon-rpg.md](docs/saloon-rpg.md); update it when `rules.js` or the limits change.

### Personality Packs

Themes are per chat: use `personalityRepo.getActivePackForChat` / `setActivePackForChat`. Registered channels store their theme in `channel_settings.active_personality_pack_id`; other joined chats use `chat_themes`.

A built-in command can override the chat's theme (`command_themes`, per channel), and `muted_chats` turns off all themes in a chat. To send a message, use `resolvePack`, which applies that order; `getActivePackForChat` returns only the stored chat theme. In `PredefinedCommandHandler`, use `sayThemed()` rather than `sayAs()`.

Message types and variables are in [docs/personality-packs.md](docs/personality-packs.md).

### Command Cooldowns

Custom and predefined command cooldowns are kept in memory and keyed by owner channel, chat and command, so chats do not block each other.

### Object Detection Architecture

Real-time stream object detection using YOLOv8 for automated chat messages when objects are detected.

**Components:**
- **StreamCapture** (`src/services/stream-capture.js`) - Captures frames from Twitch HLS streams using FFmpeg
- **YOLODetection** (`src/services/yolo-detection.js`) - Runs YOLOv8 ONNX model inference via onnxruntime-node
- **DetectionOrchestrator** - Singleton managing detection pipelines across multiple channels
- **DetectionPipeline** - EventEmitter connecting stream capture → YOLO detection → chat messages

**Flow:**
1. Admin enables detection for a channel and configures detection rules
2. When stream goes live, orchestrator starts a DetectionPipeline for that channel
3. StreamCapture extracts frames from the Twitch HLS stream at configured intervals
4. YOLODetection runs inference on each frame, returning detected objects with confidence scores
5. Pipeline checks detection rules (object type, min confidence, message template)
6. If rules match and cooldown has passed, bot sends configured message to chat
7. Detection event is logged to database for analytics

**Configuration Options:**
- `is_enabled` - Enable/disable detection for channel
- `frame_interval_ms` - How often to capture frames (default: 1000ms, 500-10000)
- `cooldown_seconds` - Wait between messages for the same object class (default: 30)
- `max_concurrent_detections` - Default: 1
- Detection rules: object class, `min_confidence` (default: 0.5), chat message template

**Database Tables:**
- `object_detection_configs` - Per-channel detection settings
- `object_detection_rules` - Object-specific detection rules with templates
- `object_detection_logs` - Detection event history for analytics

**Requirements:**
- FFmpeg and Streamlink installed on system (for stream capture)
- YOLOv8 ONNX model file in `models/` directory (download with `node scripts/download-yolo-model.js`)

### Security Architecture

The application includes comprehensive security features:

**Authentication:**
- Admin users stored with bcrypt-hashed passwords (cost factor 12)
- Session-based authentication with secure cookies
- Account lockout after 5 failed passwords or 2FA codes (15-minute duration)
- Twitch OAuth routes (`/auth/bot`, `/auth/callback`, ...) require an admin session
- Session regeneration after login
- Two-factor authentication (TOTP) with RFC 6238 compliance
- Backup codes (10 codes, 8 hex chars each, bcrypt hashed)

**Token Encryption:**
- OAuth tokens encrypted at rest using AES-256-GCM
- Unique IV per encryption operation
- Key configured via `TOKEN_ENCRYPTION_KEY` environment variable
- Backward compatible with unencrypted legacy tokens

**Web Security:**
- Helmet middleware for security headers (CSP, X-Frame-Options, etc.)
- CSRF protection via @dr.pogodin/csurf (maintained fork)
- Rate limiting (100 req/15min global; 10/15min each for login and 2FA submissions and for the OAuth routes)
- Body parser limits (10kb)
- Sensitive data redaction in logs
- Multipart form CSRF validation via query string for file uploads
- Path traversal protection on file uploads

**Docker Security:**
- Non-root user in container
- `security_opt: no-new-privileges:true`
- `cap_drop: ALL`

### Database

SQLite database with better-sqlite3. Current schema version: 14

**Core Tables:**
- `schema_version` - Tracks applied migrations
- `channels` - Registered Twitch channels
- `channel_auth` - OAuth tokens per channel (encrypted)
- `channel_settings` - Per-channel feature configuration
- `custom_commands` - !command definitions (with emoji support)
- `counter_commands` - word++ counter definitions (with emoji support)
- `bot_auth` - Bot account OAuth tokens (encrypted)
- `admin_users` - Admin user credentials with 2FA fields (totp_secret, totp_enabled, backup_codes)

**Chat Membership Tables:**
- `channel_chat_memberships` - Channels the bot should join for a connected channel
- `command_chat_scopes` - Which chats a command is enabled for
- `counter_chat_scopes` - Which chats a counter is enabled for

**Command Response Tables:**
- `command_responses` - Multiple responses per command (random selection)

**Predefined Command Tables:**
- `predefined_command_settings` - Per-channel predefined command config
- `predefined_command_chat_scopes` - Chat scope selections
- `magic_8ball_responses` - Global response pool (20 seeded)
- `custom_definitions` - Per-channel custom word definitions
- `rps_user_stats` - Per-user per-channel RPS statistics
- `trivia_user_stats` - Per-user per-channel trivia statistics

**Personality and Cache Tables:**
- `personality_packs`, `personality_templates` - Themed message templates (Cowboy Saloon is seeded)
- `horoscope_cache` - Daily horoscope responses

**Saloon RPG Tables:**
- `game_chats` - One game per Twitch room: enabled, agreement, message budget
- `game_players` - Per-room player progress
- `game_daily` - Per-room daily activity counts
- `chat_themes` - Personality pack for joined chats that are not registered channels
- `command_themes` - Personality pack per channel and built-in command (NULL pack = no theme, no row = chat's theme)
- `muted_chats` - Chats where `!personality off` turned off every theme

**Object Detection Tables:**
- `object_detection_configs` - Per-channel detection settings (enabled, frame interval, cooldown)
- `object_detection_rules` - Detection rules with object class, threshold, and message template
- `object_detection_logs` - Detection event history (channel, object, confidence, timestamp)

### Admin Web Interface

Express.js server with EJS templates and comprehensive security:
- Login required for all admin routes
- Two-factor authentication (TOTP) with QR code setup
- Dashboard with bot status
- Channel management (add/remove/configure)
- Chat membership management
- Command CRUD with cooldowns, user levels, emoji, chat scopes, and multiple responses
- Bulk import of command responses from text files
- Counter management with emoji and chat scopes
- Predefined command configuration (12 commands)
- Saloon RPG management per chat (agreement, on/off, theme, message limit, players)
- Personality pack editor with preview, import and export
- Magic 8 Ball response management
- Custom dictionary definitions
- RPS leaderboard and stats
- Trivia leaderboard and stats
- Account security settings (2FA management, backup codes)
- Object detection management (per-channel config, rules, detection logs)

## Environment Configuration

Copy `.env.example` to `.env` and configure:

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `TWITCH_CLIENT_ID` | Yes | - | From Twitch Developer Console |
| `TWITCH_CLIENT_SECRET` | Yes | - | From Twitch Developer Console |
| `TWITCH_BOT_USERNAME` | No | - | Bot account username |
| `CALLBACK_URL` | Yes | - | OAuth callback URL |
| `PORT` | No | 3000 | HTTP web server port |
| `SESSION_SECRET` | Yes* | - | Session encryption secret |
| `TOKEN_ENCRYPTION_KEY` | Yes* | - | 64-char hex key for token encryption |
| `DATABASE_PATH` | No | ./data/bot.db | SQLite database path |
| `LOG_LEVEL` | No | info | error/warn/info/debug |
| `DISCORD_ALERT_WEBHOOK` | No | - | Discord webhook for operator alerts on permanent auth failure (re-auth needed) / refresh-retry exhaustion. Unset = log-only. |
| `NODE_ENV` | No | development | development/production |
| `HTTPS_ENABLED` | No | false | Enable HTTPS for admin interface |
| `HTTPS_PORT` | No | 3443 | HTTPS web server port |
| `HTTPS_KEY_PATH` | No | ./certs/server.key | Path to SSL private key |
| `HTTPS_CERT_PATH` | No | ./certs/server.crt | Path to SSL certificate |
| `HTTPS_REDIRECT_HTTP` | No | true | Redirect HTTP to HTTPS |

\* Required in production mode

**Generate encryption key:**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Development Guidelines

- All Twitch OAuth scopes are defined in `src/config/index.js`
- Database operations go through repository layer, not direct queries
- Use `createChildLogger('component-name')` for component-specific logging
- Templates use `{variable}` syntax, processed by `src/utils/template.js`
- Settings are per-channel, stored in `channel_settings` table
- Message order: Saloon RPG, then predefined commands, then custom commands and counters
- Use `splitMessage()` from `src/utils/message-splitter.js` for long responses
- Migrations run automatically on startup via `initializeSchema()`
- Token encryption/decryption is automatic in auth-repo.js
- Never log sensitive data - logger redacts known sensitive fields

### Template Pattern in EJS

Templates use JavaScript template literals for the body:
```ejs
<%- include('../layout', { body: `
  <div>Content here</div>
  <form>
    <input type="hidden" name="_csrf" value="${csrfToken}">
  </form>
` }) %>
```

Note: Use `${variable}` for JavaScript interpolation inside template literals, NOT `<%= variable %>`.
The only exception is `login.ejs` which uses traditional EJS syntax.

### Adding a New Predefined Command

1. Add command name to `PREDEFINED_COMMANDS` array in `predefined-settings-repo.js`
2. Add command info to `getCommandInfo()` function in same file
3. Create API service in `src/services/` if needed (use `fetchWithTimeout` from `api-client.js`)
4. Add handler method in `predefined-command-handler.js`
5. Add case to switch statement in `handleCommand()` method
6. Test the command and commit

## Dependencies

```json
{
  "@dr.pogodin/csurf": "^1.18.2",
  "@twurple/api": "^8.2.0",
  "@twurple/auth": "^8.2.0",
  "@twurple/chat": "^8.2.0",
  "@twurple/eventsub-ws": "^8.2.0",
  "bcrypt": "^6.0.0",
  "better-sqlite3": "^13.2.0",
  "cookie-parser": "^1.4.7",
  "dotenv": "^18.0.10",
  "ejs": "^7.0.2",
  "express": "^5.3.0",
  "express-rate-limit": "^8.7.6",
  "express-session": "^1.19.0",
  "fluent-ffmpeg": "^2.1.3",
  "he": "^2.0.0",
  "helmet": "^9.0.0",
  "multer": "^2.5.0",
  "onnxruntime-node": "^1.31.1",
  "otpauth": "^9.6.0",
  "qrcode": "^1.5.4",
  "sanitize-html": "^2.19.0",
  "sharp": "^0.35.6",
  "winston": "^3.19.0"
}
```

**Dev Dependencies:**
```json
{
  "jest": "^30.5.2",
  "supertest": "^7.3.2"
}
```

**Requires:** Node.js 24.0.0 or higher (pinned via `.nvmrc`, `engines`, and the Docker base image)

## Continuous Integration

`.github/workflows/ci.yml` runs on every PR and push to master and is the required
merge gate (branch protection on master):
- **Test + audit job:** `npm ci`, `npm test`, then two `npm audit` gates — prod deps
  must be clean at any severity (`--omit=dev --audit-level=low`) and nothing may be
  high+ anywhere (`--audit-level=high`).
- **Docker build + boot job:** builds the real production image, runs a native-module +
  sharp acceptance check, and boots the container asserting `/healthz` is healthy.

Dependabot (`.github/dependabot.yml`) opens weekly grouped patch/minor PRs that
auto-merge after CI passes (`.github/workflows/dependabot-automerge.yml`); majors
stay individual for human review.

Note: the ~17 remaining moderate `npm audit` findings are all the dev-only
`glob` package under jest and its coverage tooling (not cleanly fixable without breaking
`jest --coverage`); they do not ship and are tolerated.

## Object Detection in Docker

The Docker base image is **glibc** (`node:24-bookworm-slim`), not Alpine/musl: `onnxruntime-node`
ships only glibc prebuilts, so YOLO inference cannot load on musl. (CI's native-acceptance
step enforces this.)

The image does not include FFmpeg or Streamlink, so object detection **cannot capture
streams in containers** until both are added to `docker/Dockerfile`. The YOLO model
(`models/*.onnx`) is gitignored and not baked in either. Run `node scripts/download-yolo-model.js` on the
host; the compose files mount `../models:/app/models:ro` to make it available. Without a
model, detection logs a warning and the bot serves everything else (graceful degradation).

## External APIs

### Twitch (Twurple)
- OAuth scopes defined in `src/config/index.js`
- Bot scopes: `chat:read`, `chat:edit`, `user:read:email`
- Channel scopes: `channel:read:subscriptions`, `moderator:read:followers`, `moderator:manage:shoutouts`

### External API Services
All services use `fetchWithTimeout` from `src/utils/api-client.js` (10 seconds unless noted).

- **ZenQuotes API** (`src/services/advice-api.js`) - `https://zenquotes.io/api/random` (quotes with author attribution)
- **icanhazdadjoke** (`src/services/dadjoke-api.js`) - Random dad jokes
- **FreeDictionaryAPI.com** (`src/services/dictionary-api.js`) - `https://freedictionaryapi.com/api/v1/entries/en/{word}` (case-sensitive; unknown words return 200 with empty `entries`; 1000 requests/hour; 5 second timeout)
- **Datamuse** (same file) - `https://api.datamuse.com/words?sp={word}&md=d&max=1`, used only when FreeDictionaryAPI.com fails. Requires an API key from 2027-02-01 (not yet supported here)
- **Random Useless Facts** (`src/services/randomfact-api.js`) - `https://uselessfacts.jsph.pl/api/v2/facts/random`
- **Horoscope.com** (`src/services/horoscope-api.js`) - reads the daily horoscope web page (15 second timeout), cached in `horoscope_cache`
- **Open Trivia Database** (`src/services/trivia-api.js`) - `https://opentdb.com/api.php` (15 second timeout)

## Twurple Documentation

Reference documentation for the Twurple library:
- General: https://twurple.js.org/
- @twurple/api: https://twurple.js.org/reference/api/
- @twurple/auth: https://twurple.js.org/reference/auth/
- @twurple/chat: https://twurple.js.org/reference/chat/
- @twurple/eventsub-ws: https://twurple.js.org/reference/eventsub-ws/

### Twurple Patterns

When implementing Twitch functionality:
- Use `RefreshingAuthProvider` for token management with automatic refresh
- Create `ApiClient` from the auth provider for API calls
- Use `ChatClient` for sending messages to channels
- Use `EventSubWsListener` for real-time events (raids, subs, etc.)
- Chat messages for commands come through ChatClient's `onMessage` event

## Docker

The project includes Docker configuration in the `docker/` directory with security hardening:

```bash
# Development (with file watching)
cd docker && docker compose -f docker-compose.dev.yml up -d

# Production
cd docker && docker compose up -d

# Create admin user in container
docker compose exec bot node scripts/create-admin.js

# Rebuild after code changes
docker compose build --no-cache && docker compose up -d
```

Environment variables for Docker are read from `.env` in the project root. See [docker/README.md](docker/README.md).

## HTTPS Support

Enable secure connections to the admin interface:

```bash
# Generate self-signed certificates for development
npm run generate-certs

# Configure in .env
HTTPS_ENABLED=true
HTTPS_PORT=3443
```

The server supports three modes:
- **HTTP only** (default): Standard HTTP on configured port
- **HTTPS with redirect**: HTTPS on HTTPS_PORT, HTTP redirects to HTTPS
- **Dual mode**: Both HTTP and HTTPS serve the app (set `HTTPS_REDIRECT_HTTP=false`)
