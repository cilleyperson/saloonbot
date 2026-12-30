# Saloon Bot

A feature-rich, multi-channel Twitch chatbot built with Node.js and the [Twurple](https://twurple.js.org/) library. Features a secure web-based admin interface with authentication, custom commands, counters, predefined fun commands, and real-time event handling.

![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?logo=node.js&logoColor=white)
![License](https://img.shields.io/badge/License-GPL--3.0-blue.svg)
![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?logo=docker&logoColor=white)
![Twitch](https://img.shields.io/badge/Twitch-API-9146FF?logo=twitch&logoColor=white)

---

## Table of Contents

- [Features](#features)
- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [Installation](#installation)
- [Configuration](#configuration)
- [Security](#security)
- [Deployment](#deployment)
- [Admin Interface](#admin-interface)
- [Bot Commands](#bot-commands)
- [Object Detection](#object-detection)
- [Project Structure](#project-structure)
- [Documentation](#documentation)
- [Contributing](#contributing)
- [License](#license)

---

## Features

### Core Features
- **Multi-Channel Support** - Connect to and manage multiple Twitch channels simultaneously
- **Custom Commands** - Create `!command` triggers with customizable responses, per-chat cooldowns, permission levels, emoji prefixes, and multiple response options
- **Counter Commands** - Track counts with `word++` syntax (e.g., `death++` for death counters) with optional emoji prefixes
- **Chat Memberships** - Join other channels' chats and enable commands across multiple chats
- **Self-Healing Connection** - Tokens are refreshed before they expire, and dropped chats are rejoined

### Security Features
- **Admin Authentication** - Secure login with bcrypt password hashing and account lockout
- **Two-Factor Authentication** - TOTP-based 2FA with QR code setup and backup codes
- **Token Encryption** - OAuth tokens encrypted at rest using AES-256-GCM
- **CSRF Protection** - Cross-site request forgery protection on all forms
- **Security Headers** - Comprehensive HTTP security headers via Helmet
- **Rate Limiting** - Protection against brute force and DoS attacks
- **Session Security** - Secure cookie configuration with httpOnly and sameSite

### Predefined Commands (12 Commands)
- **Random Advice** (`!advice`) - Get inspirational quotes with author attribution
- **Magic 8 Ball** (`!ball`) - Get random fortune-telling responses
- **Bot Commands** (`!botcommands`) - List all enabled commands for the current chat
- **Dad Jokes** (`!dadjoke`) - Get random dad jokes from icanhazdadjoke.com
- **Dictionary** (`!define`) - Look up word definitions via API with custom overrides
- **Daily Horoscope** (`!horoscope`) - Get daily horoscope readings for any zodiac sign
- **Personality** (`!personality`) - Show or change the chat's theme (moderators only)
- **Random Fact** (`!randomfact`) - Get random useless but interesting facts
- **Rock Paper Scissors** (`!rps`) - Play against the bot with persistent statistics
- **RPS Stats** (`!rpsstats`) - View your Rock Paper Scissors statistics
- **Trivia** (`!trivia`) - Answer trivia questions with a 30-second timer
- **Trivia Stats** (`!triviastats`) - View your trivia statistics and streak

### Saloon RPG (`!saloon`)
- **Chat Game** - Chatters earn XP by talking, pick a class, train skills, duel and pull off group heists
- **Works in Joined Chats** - Needs only chat, so the streamer does not have to connect their Twitch account
- **Opt-In** - Off in every chat until an admin records that the streamer has agreed
- **Quiet** - The bot speaks only in reply to a chatter, within message limits

See the [Saloon RPG guide](docs/saloon-rpg.md) for setup, rules and limits.

### Personality Packs
- **Themed Messages** - Give the bot a voice, such as the included Cowboy Saloon pack
- **Per-Command Themes** - Theme one built-in command, such as `!saloon`, and leave the others as they are
- **Per-Chat Themes** - Each chat has its own theme, which its moderators can change with `!personality`
- **Pack Editor** - Create, preview, duplicate, import and export packs

See the [personality pack guide](docs/personality-packs.md).

### Object Detection (Experimental)
- **YOLO-Powered Detection** - Real-time object detection on live Twitch streams
- **Stream Capture** - FFmpeg-based frame capture from Twitch streams
- **Detection Logging** - Track and review detection events with timestamps
- **Web Dashboard** - View detection status and logs per channel

### Event Handling
- **Raid Shoutouts** - Automatic thank-you messages when your channel receives a raid
- **Subscription Notifications** - Welcome new subs, resubs, and gift subs

### Admin Interface
- **Secure Web Dashboard** - Password-protected admin interface
- **Channel Management** - Add, remove, and configure channels
- **Real-time Status** - Monitor bot connection status and activity

---

## Prerequisites

Before you begin, ensure you have the following:

- **Node.js 24 or higher** - [Download Node.js](https://nodejs.org/)
- **Twitch Developer Application** - [Create one here](https://dev.twitch.tv/console/apps)
- **Git** (optional) - For cloning the repository

### Twitch Application Setup

1. Go to the [Twitch Developer Console](https://dev.twitch.tv/console/apps)
2. Click "Register Your Application"
3. Fill in the details:
   - **Name**: Your bot's name (e.g., "Saloon Bot")
   - **OAuth Redirect URLs**: `http://localhost:3000/auth/callback`
   - **Category**: Chat Bot
4. Click "Create"
5. Note your **Client ID** and generate a **Client Secret**

---

## Quick Start

```bash
# Clone the repository
git clone https://github.com/cilleyperson/saloonbot.git
cd saloonbot

# Install dependencies
npm install

# Copy environment file and configure
cp .env.example .env
# Edit .env with your Twitch credentials and secrets

# Create an admin user
npm run create-admin

# Start the bot
npm start
```

Then open `http://localhost:3000` in your browser, log in with your admin credentials, and authenticate the bot.

---

## Installation

### 1. Clone the Repository

```bash
git clone https://github.com/cilleyperson/saloonbot.git
cd saloonbot
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment

Copy the example environment file:

```bash
cp .env.example .env
```

Edit `.env` with your configuration (see [Configuration](#configuration) section).

### 4. Create Admin User

Create an admin user to access the web interface:

```bash
# Fully interactive (prompts for username and password)
npm run create-admin

# With username (password prompted securely)
npm run create-admin <username>
```

**Note:** Passwords are always entered interactively and never via command line to prevent exposure in shell history and process lists.

**Password Requirements:**
- Minimum 12 characters
- At least one uppercase letter
- At least one lowercase letter
- At least one number

### 5. Start the Bot

```bash
npm start
```

### 6. Complete Setup in Browser

1. Open `http://localhost:3000` in your browser
2. Log in with your admin credentials
3. Click "Authenticate Bot" to connect your bot's Twitch account
4. Add channels via the Channels page

---

## Configuration

### Environment Variables

Create a `.env` file in the project root with the following variables:

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `TWITCH_CLIENT_ID` | Yes | - | Your Twitch application Client ID |
| `TWITCH_CLIENT_SECRET` | Yes | - | Your Twitch application Client Secret |
| `TWITCH_BOT_USERNAME` | No | - | The Twitch account username for the bot |
| `CALLBACK_URL` | Yes | - | OAuth callback URL (must match Twitch app settings) |
| `PORT` | No | `3000` | Web server port |
| `SESSION_SECRET` | Yes* | - | Random string for session encryption (32+ chars) |
| `TOKEN_ENCRYPTION_KEY` | Yes* | - | 64-character hex string for token encryption |
| `DATABASE_PATH` | No | `./data/bot.db` | Path to SQLite database file |
| `LOG_LEVEL` | No | `info` | Logging level: `error`, `warn`, `info`, `debug` |
| `DISCORD_ALERT_WEBHOOK` | No | - | Discord webhook URL for operator alerts on permanent auth failure (re-auth needed). Leave blank to log only. See [docs/reliability/](docs/reliability/howto-operate-bot-connection.md). |
| `NODE_ENV` | No | `development` | Environment: `development` or `production` |
| `HTTPS_ENABLED` | No | `false` | Enable HTTPS for the admin interface |
| `HTTPS_PORT` | No | `3443` | HTTPS server port |
| `HTTPS_KEY_PATH` | No | `./certs/server.key` | Path to SSL private key |
| `HTTPS_CERT_PATH` | No | `./certs/server.crt` | Path to SSL certificate |
| `HTTPS_REDIRECT_HTTP` | No | `true` | Redirect HTTP requests to HTTPS |

\* Required in production mode (`NODE_ENV=production`)

### Generate Token Encryption Key

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Example Configuration

```env
# Twitch Application Credentials
TWITCH_CLIENT_ID=abc123def456
TWITCH_CLIENT_SECRET=secret789xyz

# Bot Account Username
TWITCH_BOT_USERNAME=mycoolbot

# OAuth Callback URL
CALLBACK_URL=http://localhost:3000/auth/callback

# Web Server Configuration
PORT=3000
SESSION_SECRET=your-super-secret-random-string-here

# Security (required for production)
TOKEN_ENCRYPTION_KEY=your-64-character-hex-key-here

# Database Configuration
DATABASE_PATH=./data/bot.db

# Logging Level
LOG_LEVEL=info

# Operator alerts (optional): Discord webhook for permanent auth-failure notices
DISCORD_ALERT_WEBHOOK=

# Environment
NODE_ENV=development
```

---

## Security

Saloon Bot includes comprehensive security features to protect your deployment.

### Admin Authentication

- Password-based login with bcrypt hashing (cost factor 12)
- Account lockout after 5 failed passwords or 2FA codes (15-minute duration)
- Session-based authentication with secure cookies
- Automatic session regeneration after login

### Two-Factor Authentication (2FA)

Optional but recommended TOTP-based two-factor authentication:
- RFC 6238 compliant time-based one-time passwords
- QR code generation for easy authenticator app setup
- 10 backup codes for account recovery (single-use)
- Works with any TOTP authenticator (Google Authenticator, Authy, 1Password, etc.)

To enable 2FA:
1. Log in to the admin interface
2. Go to Account → Security Settings
3. Click "Enable Two-Factor Authentication"
4. Scan the QR code with your authenticator app
5. Enter the verification code
6. Save your backup codes in a secure location

### Token Encryption

OAuth tokens are encrypted at rest using AES-256-GCM:
- Unique IV generated per encryption operation
- Automatic encryption/decryption in the repository layer
- Backward compatible with existing unencrypted tokens

To migrate existing tokens to encrypted format:
```bash
# Preview migration
node scripts/migrate-tokens.js --dry-run

# Run migration
node scripts/migrate-tokens.js
```

### Security Headers

The following security headers are set via Helmet:
- Content-Security-Policy
- X-Content-Type-Options
- X-Frame-Options
- Strict-Transport-Security (when using HTTPS)
- Referrer-Policy

### Rate Limiting

- All pages: 100 requests per 15 minutes
- Login and 2FA submissions: 10 per 15 minutes
- Twitch authorization routes: 10 requests per 15 minutes, admin login required

### CSRF Protection

All POST forms are protected with CSRF tokens to prevent cross-site request forgery attacks.

---

## Deployment

### Development

For local development with auto-reload on file changes:

```bash
npm run dev
```

### Testing

Run the test suite:

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage report
npm run test:coverage
```

### Production

#### 1. Prepare the Environment

```bash
git clone https://github.com/cilleyperson/saloonbot.git
cd saloonbot
npm ci --omit=dev

# Configure environment
cp .env.example .env
# Edit .env with production values
```

#### 2. Set Production Environment Variables

```env
NODE_ENV=production
LOG_LEVEL=info
CALLBACK_URL=https://yourdomain.com/auth/callback
SESSION_SECRET=use-a-very-long-random-string
TOKEN_ENCRYPTION_KEY=your-64-character-hex-key
```

> **Important:** Both `SESSION_SECRET` and `TOKEN_ENCRYPTION_KEY` are required in production mode.

#### 3. Create Admin User

```bash
npm run create-admin
```

#### 4. Start the Bot

Using a process manager (recommended):

**With PM2:**
```bash
npm install -g pm2
pm2 start index.js --name "saloon-bot"
pm2 save
pm2 startup
```

**Updating a PM2 install:**
```bash
pm2 stop saloon-bot
cp data/bot.db data/bot-backup-$(date +%Y%m%d).db
git pull
npm ci --omit=dev
pm2 restart saloon-bot
```

Stop the bot before copying `data/bot.db`: a copy made while it runs can miss recent changes.
Database migrations run at the next start.

**With systemd:**

Create `/etc/systemd/system/saloon-bot.service`:

```ini
[Unit]
Description=Saloon Bot
After=network.target

[Service]
Type=simple
User=botuser
WorkingDirectory=/path/to/saloonbot
ExecStart=/usr/bin/node index.js
Restart=on-failure
RestartSec=10
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
```

Then enable and start:
```bash
sudo systemctl enable saloon-bot
sudo systemctl start saloon-bot
```

### Docker Deployment

#### Quick Start with Docker

```bash
cd saloonbot

# Copy and configure environment
cp .env.example .env
# Edit .env with your credentials

# Build and start
cd docker
docker compose up -d

# Create admin user in container
docker compose exec bot node scripts/create-admin.js
```

#### Docker Commands

```bash
# Start (detached)
docker compose up -d

# View logs
docker compose logs -f

# Stop
docker compose down

# Rebuild after code changes
docker compose build --no-cache && docker compose up -d
```

### HTTPS Configuration

#### Development (Self-Signed Certificates)

```bash
npm run generate-certs

# Enable in .env
HTTPS_ENABLED=true
HTTPS_PORT=3443
```

#### Production

Use certificates from a trusted CA like [Let's Encrypt](https://letsencrypt.org/), or use a reverse proxy like nginx for SSL termination.

---

## Admin Interface

Access the admin interface at `http://localhost:3000` (or `https://localhost:3443` if HTTPS is enabled).

### First-Time Setup

1. **Log In**
   - Enter your admin username and password created during installation

2. **Authenticate the Bot**
   - Click "Authenticate Bot" on the dashboard
   - Log in with your bot's Twitch account
   - Authorize the requested permissions

3. **Add a Channel**
   - Go to the Channels page
   - Click "Add Channel"
   - Authenticate with the channel owner's Twitch account
   - The bot will automatically join the channel

### Dashboard Features

| Section | Description |
|---------|-------------|
| **Dashboard** | Bot status, connected channels overview |
| **Channels** | Manage connected channels, view status |
| **Commands** | Create and manage custom `!commands` with bulk import |
| **Counters** | Create and manage `word++` counters |
| **Predefined Commands** | Enable/configure built-in commands (12 commands) |
| **Chat Memberships** | Join additional chats for cross-channel commands |
| **Saloon RPG** | Record agreement, turn the game on or off, set limits and themes, manage players |
| **Personality** | Create and edit personality packs |
| **Object Detection** | Monitor YOLO detection status and view detection logs |
| **Account Security** | Two-factor authentication and backup codes |

---

## Bot Commands

### Custom Commands

Create your own commands through the admin interface:

| Example | Response |
|---------|----------|
| `!hello` | "Hello, {user}! Welcome to the stream!" |
| `!discord` | "Join our Discord: https://discord.gg/example" |

**Template Variables:**
- `{user}` - Username who triggered the command
- `{channel}` - Current channel name
- `{args}` - All arguments after the command
- `{arg1}`, `{arg2}`, `{arg3}` - Individual arguments

Cooldowns apply per chat: using a command in one chat does not block it in another.

### Counter Commands

Track things with increment syntax:

| Trigger | Response Example |
|---------|------------------|
| `death++` | "death count: 42" |
| `fail++` | "fail count: 17" |

### Predefined Commands

| Command | Description |
|---------|-------------|
| `!advice` | Random quote with its author |
| `!ball [question]` | Magic 8 Ball responses |
| `!botcommands` | List enabled commands |
| `!dadjoke` | Random dad jokes |
| `!define <word>` | Dictionary lookup |
| `!horoscope <sign>` | Daily horoscope reading |
| `!personality [name\|on\|off]` | Show or change this chat's theme (moderators only) |
| `!randomfact` | Random useless facts |
| `!rps <choice>` | Rock Paper Scissors |
| `!rpsstats` | Your RPS statistics |
| `!trivia` | Start a trivia question |
| `!triviastats` | Your trivia statistics |

### Saloon RPG

Played with `!saloon` in chats where the game is on. See [all commands](docs/saloon-rpg.md#commands).

---

## Object Detection

Saloon Bot includes an experimental YOLO-based object detection feature that can analyze live Twitch streams in real-time.

### Prerequisites

- **FFmpeg** - Required for stream capture (`ffmpeg -version` to verify)
- **Streamlink** - Required to extract HLS stream URLs from Twitch (`pip install streamlink`)
- **YOLO Model** - Downloaded automatically via script

### Setup

```bash
# Install streamlink (Python required)
pip install streamlink

# Download the YOLO model (YOLOv8n - ~6MB)
node scripts/download-yolo-model.js

# The model will be saved to ./models/yolov8n.onnx
```

### How It Works

1. **Stream URL Resolution** - Streamlink extracts the HLS stream URL from Twitch
2. **Stream Capture** - FFmpeg captures frames from the HLS stream
3. **Object Detection** - YOLOv8 processes frames using ONNX Runtime
4. **Event Logging** - Detections are logged to the database with timestamps
5. **Web Dashboard** - View detection status and logs in the admin interface

### Detection Classes

The YOLO model can detect 80 common object classes including:
- People, animals, vehicles
- Sports equipment, furniture
- Electronics, food items

### Accessing Detection Dashboard

1. Log in to the admin interface
2. Navigate to **Object Detection** in the menu
3. Select a channel to view its detection status and logs

### Notes

- Detection only runs when the stream is live
- Frames are captured every second by default (0.5 to 10 seconds)
- The Docker image does not include FFmpeg or Streamlink, so detection does not work there without adding them
- Detection logs are stored per-channel and can be cleared

---

## Project Structure

```
saloonbot/
├── index.js                 # Application entry point
├── package.json             # Dependencies and scripts
├── .env.example             # Environment template
├── CLAUDE.md                # AI assistant context
├── README.md                # This file
├── LICENSE                  # GPL-3.0 license
│
├── docker/                  # Docker configuration
│   ├── Dockerfile
│   ├── docker-compose.yml
│   └── docker-compose.dev.yml
│
├── migrations/              # Database migrations (14 total)
│   ├── 001_initial_schema.sql
│   ├── 002_chat_scope.sql
│   ├── 003_predefined_commands.sql
│   ├── 004_command_responses.sql
│   ├── 005_emoji_support.sql
│   ├── 006_trivia_stats.sql
│   ├── 007_admin_users.sql
│   ├── 008_two_factor_auth.sql
│   ├── 009_horoscope_cache.sql
│   ├── 010_object_detection.sql
│   ├── 011_auth_twitch_id.sql
│   ├── 012_personality_packs.sql
│   ├── 013_saloon_rpg.sql
│   └── 014_command_themes.sql
│
├── tests/                   # Jest test suite
│   ├── setup.js
│   ├── unit/
│   └── integration/
│
├── scripts/                 # Utility scripts
│   ├── generate-certs.sh         # Generate SSL certificates
│   ├── create-admin.js           # Create admin user
│   ├── migrate-tokens.js         # Encrypt existing tokens
│   ├── download-yolo-model.js    # Download YOLO detection model
│   └── migrate-auth-twitch-ids.js # Backfill auth Twitch IDs
│
├── public/                  # Static web assets
│   ├── css/style.css
│   ├── images/              # Logo and icons
│   └── js/                  # Theme, navigation, toasts
│
├── src/
│   ├── bot/                 # Bot core functionality
│   │   ├── index.js         # BotCore class
│   │   ├── auth-manager.js  # Multi-user OAuth handling
│   │   ├── channel-manager.js
│   │   ├── event-handler.js
│   │   ├── personality-chat-client.js # Applies themes to messages
│   │   └── handlers/        # Event handlers
│   │
│   ├── game/                # Saloon RPG
│   │   ├── index.js         # Game class
│   │   ├── rules.js         # XP, levels, classes, odds
│   │   └── message-budget.js # Message limits
│   │
│   ├── constants/           # YOLO class names
│   │
│   ├── config/              # Configuration
│   │   └── index.js
│   │
│   ├── database/            # Data layer
│   │   ├── index.js         # SQLite connection
│   │   ├── schema.js        # Table definitions
│   │   └── repositories/    # Data access (17 repos)
│   │
│   ├── services/            # API and detection services
│   │   ├── advice-api.js         # Advice API integration
│   │   ├── dadjoke-api.js        # Dad jokes API
│   │   ├── dictionary-api.js     # Dictionary API
│   │   ├── horoscope-api.js      # Horoscope API
│   │   ├── randomfact-api.js     # Random facts API
│   │   ├── trivia-api.js         # Trivia API
│   │   ├── stream-status.js      # Twitch stream status checks
│   │   ├── stream-capture.js     # FFmpeg stream capture
│   │   ├── yolo-detection.js     # YOLO object detection
│   │   ├── detection-pipeline.js # Detection processing pipeline
│   │   └── detection-orchestrator.js # Detection coordination
│   │
│   ├── utils/               # Utilities
│   │   ├── alert.js         # Discord operator alerts
│   │   ├── api-client.js    # External API wrapper
│   │   ├── crypto.js        # Token encryption
│   │   ├── logger.js        # Winston logger
│   │   ├── message-splitter.js
│   │   ├── template.js
│   │   └── totp.js          # Two-factor codes
│   │
│   └── web/                 # Web interface
│       ├── index.js         # Express app
│       ├── middleware/      # Express middleware
│       │   └── auth.js      # Authentication
│       ├── routes/          # HTTP routes (12 route files)
│       │   ├── auth.js      # OAuth routes
│       │   ├── login.js     # Login/logout
│       │   ├── object-detection.js # Detection dashboard
│       │   └── ...
│       └── views/           # EJS templates
│           ├── object-detection/  # Detection views
│           └── ...
│
├── models/                  # YOLO model files (gitignored)
│   └── yolov8n.onnx         # Downloaded via script
│
└── docs/                    # Documentation
    ├── saloon-rpg.md        # Saloon RPG guide
    ├── personality-packs.md # Personality pack guide
    ├── reliability/         # Operations and CI docs
    └── ...                  # Historical plans and reviews
```

---

## Troubleshooting

### Common Issues

**Can't log in to admin interface**
- Ensure you've created an admin user with `npm run create-admin`
- Check password meets requirements (12+ chars, mixed case, numbers)
- Account may be locked after 5 failed attempts (wait 15 minutes)

**Bot won't connect to chat**
- Log in to the admin interface first
- Click "Authenticate Bot" on the dashboard
- Verify your Twitch application credentials

**Commands not working**
- Check if the command is enabled in the admin interface
- Verify the chat scope settings
- Check cooldown settings
- For `!saloon`, see the [Saloon RPG troubleshooting table](docs/saloon-rpg.md#troubleshooting)

**Token encryption errors**
- Ensure `TOKEN_ENCRYPTION_KEY` is set (64 hex characters)
- Run `node scripts/migrate-tokens.js` to encrypt existing tokens

**Two-factor authentication issues**
- Ensure your device clock is synchronized (TOTP is time-based)
- Use backup codes if you've lost access to your authenticator
- Backup codes are single-use. Generate new ones under **Security** with your password and a current code

**Object detection not working**
- Ensure Streamlink is installed (`pip install streamlink`)
- Ensure FFmpeg is installed on your system (`ffmpeg -version`)
- Run `node scripts/download-yolo-model.js` to download the YOLO model
- Check that the channel is live (detection only works on live streams)
- Verify ONNX Runtime is installed (`npm install onnxruntime-node`)
- Check logs for "Stream is offline" or "Streamlink is not installed" errors

### Logs

```bash
# Direct Node.js - logs to console

# PM2
pm2 logs saloon-bot

# Docker
docker compose logs -f

# systemd
journalctl -u saloon-bot -f
```

---

## Documentation

In-depth docs live in [`docs/`](docs/), organized by the
[Diataxis](https://diataxis.fr/) framework (reference / explanation / how-to).

**Features:**

| Doc | What it covers |
|-----|----------------|
| [Saloon RPG](docs/saloon-rpg.md) | Setup, commands, XP and odds, message limits, stored data |
| [Personality packs](docs/personality-packs.md) | Per-chat themes, the pack editor, message types and variables |
| [Docker setup](docker/README.md) | Containers, helper scripts, backup and restore |

**Reliability & operations** ([`docs/reliability/`](docs/reliability/)):

| Doc | Type | What it covers |
|-----|------|----------------|
| [Auth & connection resilience](docs/reliability/reference-auth-resilience.md) | Reference | Token health states, `AuthManager` API, `/health/auth`, dashboard panels, env |
| [Why auth resilience works this way](docs/reliability/explanation-auth-resilience.md) | Explanation | The rejoin bug, token-centric recovery, single-flight, proactive sweep, trade-offs |
| [Operate the bot's connection](docs/reliability/howto-operate-bot-connection.md) | How-to | Read the health panels, configure alerts, respond to disconnects, re-authenticate |
| [CI & security pipeline](docs/reliability/reference-ci-security-pipeline.md) | Reference | CI jobs, audit gates, Dependabot config, branch protection, Docker image |
| [Why the CI gate exists](docs/reliability/explanation-ci-security-pipeline.md) | Explanation | The 24-vuln pileup, gate scoping, glibc base, auto-merge safety |
| [Contribute through the CI gate](docs/reliability/howto-contribute-through-ci.md) | How-to | Branch, reproduce the gate locally, merge, Dependabot auto-merge flow |

**Historical records:** `docs/feature-plan-1/`, `docs/feature-plan-obj-dect/`, `docs/bug-twitch-api-errors/`
and `docs/sec-review-1/` are plans and reviews from the time they were written. They do not
describe the current code, and some planned features were never built.

---

## Contributing

Contributions are welcome! Please follow these steps:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Make your changes
4. Run `npm test`
5. Commit (`git commit -m "Add amazing feature"`)
6. Push (`git push origin feature/amazing-feature`)
7. Open a Pull Request

### Development Guidelines

- Use `createChildLogger('component-name')` for logging
- Database operations go through the repository layer
- Follow existing patterns for handlers and routes
- Template variables use `{variable}` syntax

---

## License

This project is licensed under the GNU General Public License v3.0 (GPL-3.0) - see the [LICENSE](LICENSE) file for details.

---

## Acknowledgments

- [Twurple](https://twurple.js.org/) - Twitch API library
- [FreeDictionaryAPI.com](https://freedictionaryapi.com/) - Dictionary definitions, sourced from [Wiktionary](https://en.wiktionary.org/) under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- [Datamuse API](https://www.datamuse.com/api/) - Backup dictionary definitions
- [icanhazdadjoke](https://icanhazdadjoke.com/) - Dad jokes API
- [ZenQuotes](https://zenquotes.io/) - Quotes for `!advice`
- [Random Useless Facts](https://uselessfacts.jsph.pl/) - Random facts API
- [Open Trivia Database](https://opentdb.com/) - Trivia questions API
- [Horoscope.com](https://www.horoscope.com/) - Daily horoscope readings
- [Ultralytics YOLO](https://github.com/ultralytics/ultralytics) - Object detection model

---

<p align="center">
  Made with &#10084; for the Twitch community
</p>
