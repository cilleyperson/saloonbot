# Personality packs

A personality pack is a theme for the bot's messages: a set of templates for each kind of
message. The bot picks one of the matching templates at random. **Cowboy Saloon** is included.

Each chat has its own theme, and a built-in command can have one that differs from the chat's.
Without a theme the bot sends its normal messages. It does the same for any kind of message
that the pack has no template for.

## Choose a chat's theme

| Where | Who | Which chat |
|-------|-----|------------|
| `!personality <name>` in chat | Moderators and the streamer | The chat it is typed in |
| Channel **Settings** page | Admin | The channel's own chat |
| **Saloon RPG** page of a chat | Admin | That chat. The game does not need to be on |

`!personality` alone shows the current theme. The command must be enabled for that chat under
**Predefined**.

## Choose a command's theme

Set these in the admin site. A command's theme applies in every chat the channel connects to.

| Command | Where |
|---------|-------|
| `!saloon` | The channel's **Saloon RPG** page |
| `!advice` `!ball` `!dadjoke` `!define` `!horoscope` `!randomfact` `!rps` `!trivia` | **Predefined**, then **Configure** |

Choose **Use the chat's theme** (the default), **No theme**, or a pack. For example, to theme only
`!saloon`, give it Cowboy Saloon and leave the chat without a theme.

If several channels connect to the same chat, the chat's own channel decides, then the channel
that was added first. Channels that use the chat's theme for that command are skipped.

## Turn themes off in a chat

`!personality off` turns off every theme in that chat, including command themes.
`!personality on` restores them, and `!personality <name>` restores them with a new chat theme.
The chat's **Saloon RPG** page has a button that does the same.

Before command themes existed, `!personality off` only removed the chat's theme. Chats that used
it then are not recorded as off, so turn themes off there before you set a command theme.

## Manage packs

Open **Personality** in the admin site to create, edit, preview, duplicate, export, import or
delete packs. The included pack cannot be deleted. Deleting a pack returns the chats using it
to normal messages.

Import and export use JSON:

```json
{
  "name": "Pirate Ship",
  "description": "Arrr",
  "author": "You",
  "templates": {
    "8ball_response": ["The sea whispers... {response}"],
    "error_response": ["Blimey! {original}"]
  }
}
```

`name` and `templates` are required, and the name must be new. Unknown message types are
skipped and reported. Form submissions are limited to 10 KB, so larger packs cannot be
imported or saved from the admin site.

## Message types

These are the main variables for each type. `{original}` works in every type and is
the message the bot would have sent without a theme.

| Type | Variables |
|------|-----------|
| `8ball_response` | `{response}` |
| `raid_shoutout` | `{raider}` `{viewers}` |
| `counter_increment` | `{word}` `{count}` `{emoji}` |
| `sub_notification` | `{user}` |
| `resub_notification` | `{user}` `{months}` |
| `gift_sub_notification` | `{gifter}` `{gift_count}` |
| `trivia_question` | `{question}` `{category}` `{difficulty}`. Include `{question}` so that chat sees the question |
| `trivia_correct` | `{user}` `{answer}` `{points}` |
| `trivia_timeout` | `{answer}` |
| `rps_result` | `{user}` `{user_choice}` `{bot_choice}` `{result}` |
| `dadjoke_intro` | `{joke}` |
| `advice_intro` | `{quote}`, which already includes the author's name. `{author}` is empty |
| `fact_intro` | `{fact}` |
| `define_response` | `{word}` `{definition}` |
| `horoscope_intro` | `{sign}` `{horoscope}` |
| `command_response` | `{response}`. Custom commands |
| `saloon_response` | `{response}`. Saloon RPG replies. A pack without this type uses `command_response` |
| `detection_alert` | `{object}` `{confidence}` |
| `error_response` | `{original}` |

An unknown variable is left in the message as typed.
