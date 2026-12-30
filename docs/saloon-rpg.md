# Saloon RPG

A chat game played with `!saloon`. Chatters earn XP by talking, pick a class, train
skills, duel each other and pull off group heists.

It needs only chat messages. It works in any chat the bot has joined, even if the
streamer has never connected their Twitch account.

- [Set it up](#set-it-up)
- [Commands](#commands)
- [Rules](#rules)
- [Limits](#limits)
- [Manage a chat](#manage-a-chat)
- [Data](#data)
- [Troubleshooting](#troubleshooting)
- [For developers](#for-developers)

## Set it up

The game is off in every chat until an admin records that the streamer has agreed.

1. For a chat other than your own, add it under **Memberships** first.
2. Open the channel in the admin site and choose **Saloon RPG**.
3. Choose **Manage** next to the chat.
4. Tick **The streamer has agreed to the game in their chat**, then **Turn on the game**.
   Your admin name and the date are recorded.

The bot must be running the first time, because it looks up the chat's Twitch ID.

Before adding other people's chats, check Twitch's Developer Agreement for its rules on
storing chat data and on games of chance. The game has no wagers.

## Commands

| Command | What it does |
|---------|--------------|
| `!saloon` | Short help |
| `!saloon me` | Your level, XP, skills, duel record and last result |
| `!saloon class <name>` | Choose or change your class |
| `!saloon train <skill>` | Spend a skill point |
| `!saloon top` | The five players with the most XP |
| `!saloon duel @name` | Challenge someone who has played in this chat |
| `!saloon accept` | Accept a challenge made to you |
| `!saloon heist` | Start a heist, or join the one that is gathering |
| `!saloon join` | Join the heist (no reply; the result names the crew) |
| `!saloon on` / `!saloon off` | Moderators and the streamer only |

`!saloon off` typed by a moderator turns the game off; a moderator can turn it on again.
Typed by the streamer, it also withdraws the agreement, so an admin must confirm it again.
That includes you in your own channel. Progress is kept either way.

## Rules

### XP

| Action | XP |
|--------|----|
| Chatting | 15 |
| Raid, sub, resub or gift sub | 50 |
| Successful heist / failed heist | 40 / 10 |
| Trivia win | 20 |
| Duel won / lost | 15 / 5 |
| Rock Paper Scissors win | 10 |

Each kind of XP is given at most once a minute per chatter. Commands, counters and
repeating your last message earn nothing. A gift sub credits the gifter; anonymous gifts
credit nobody. Known bots do not earn chat XP.

### Levels

Level *n* needs 50 × *n* × (*n* − 1) XP: 100 for level 2, 300 for level 3, 600 for level 4,
up to level 50. Each level after the first gives one skill point.

### Classes and skills

| Class | Bonus |
|-------|-------|
| `gunslinger` | +2 aim |
| `outlaw` | +2 luck |
| `doc` | +2 grit |
| `prospector` | +2 charm |

- **Duels** use aim (counted twice), grit and luck. Each side's chance stays between 20% and 80%.
- **Heists** use charm (counted twice), luck and grit, averaged over the crew. Each extra
  member adds 8 percentage points. The chance stays between 20% and 90%.

A challenge lasts 60 seconds, and each chat has one open challenge at a time. A heist
gathers for 60 seconds, and a chat can start one every 10 minutes.

## Limits

The bot speaks only in reply to a chatter. XP and level-ups are silent; a level-up is
shown the next time that player uses `!saloon me` or finishes a duel or heist.

Twitch limits a bot that is not a moderator to 20 messages per 30 seconds across all chats.
The game stays well below that:

- 8 game messages per 30 seconds across all chats
- 6 per minute in each chat by default, adjustable from 2 to 20
- One command every 5 seconds per chatter

Replies over a limit are skipped, not queued. A duel or heist starts only if there is also
room for its result.

## Theme only the game

The channel's **Saloon RPG** page has a theme for `!saloon` alone. It applies in every chat the
channel connects to and leaves the bot's other messages as they are.

## Manage a chat

The chat's Saloon RPG page lets you:

- **Turn off** the game for a while, keeping the agreement
- **Withdraw agreement**
- Choose the chat's **theme**, or turn off all themes there (see [Personality packs](personality-packs.md))
- Change **Game messages per minute**
- **Reset** a player to level 1 or **Delete** a player's data
- See the last 14 days with activity (UTC): messages, commands, duels and heists, players who
  took part, and skipped replies

If one of your custom commands is also called `!saloon`, the game answers it while the game is on.

## Data

Migration 013 adds these tables:

| Table | Contents |
|-------|----------|
| `game_chats` | One row per Twitch room: on or off, agreement, message limit |
| `game_players` | XP, class, skills, duel record and last result per player per room |
| `game_daily` | Daily counts per room |
| `chat_themes` | Theme of each joined chat that is not a registered channel |

Rooms and players are stored by Twitch ID, so renaming an account keeps its progress.
Progress is separate in every chat. Message text is never stored: the last message from
each recent chatter is held in memory to detect repeats. Players stay in the database
until deleted.

## Troubleshooting

| Problem | Check |
|---------|-------|
| No reply to `!saloon` | The game is on for that chat, the owner channel is active, and the bot is in the chat |
| Some replies are missing | **Skipped replies** on the chat's page. Raise the message limit if it keeps growing |
| Replies are sent but never appear | `Twitch rejected a chat message` in the logs. Slow mode and other chat restrictions cause this |
| A running duel or heist disappeared | Running events are cancelled, without a message, when the bot restarts or the game is turned off |
| Anything else | Log entries with `"component":"game"` |

## For developers

| File | Purpose |
|------|---------|
| `src/game/rules.js` | XP values, levels, classes and odds. Pure functions |
| `src/game/message-budget.js` | Message limits |
| `src/game/index.js` | `Game`: XP, commands, duels and heists |
| `src/database/repositories/game-repo.js` | All game queries |
| `src/web/routes/saloon.js` | Admin pages |

`EventHandler` passes each message to `Game.onMessage` before the built-in and custom
commands. Raids, subs and gifts arrive as chat notices, not through EventSub. Keep these rules:

- Never require the streamer's authorization or EventSub.
- Speak only in reply to a chatter, and only through `MessageBudget`.
- Save state before sending, and never await a send. It can hang after a disconnect.
- Ignore Shared Chat copies, which come from another streamer's chat.
