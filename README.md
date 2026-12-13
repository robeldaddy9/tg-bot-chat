# Bot Chat

Use Telegram bots as chat accounts. A local chat server with a Discord-style web UI — all in **one file**, no dependencies (Node 18+).

## Run

```bash
node server.js
```

Then open http://localhost:3000, create an account, and paste a Telegram **bot token** (get one from [@BotFather](https://t.me/BotFather)).

Set a custom port with `PORT=8080 node server.js`.

## Features

- Multi-account: each account holds its own bot token and chat history
- Chats: DMs, groups, channels — replies, edits, deletions, media (photos, videos, files, stickers, GIFs, voice)
- Image viewer with zoom/rotate, shared-media gallery, message search (chats, messages, people)
- Telegram reactions (emoji picker) and polls (create + live results)
- Profile photo galleries with automatic refresh when someone changes their avatar
- Collapsible sidebar, themes (dark / midnight / light), notification sounds, keyboard shortcuts (`?` shows the list)

## Notes

- Data is stored locally in `accounts.json` (password hashes + bot tokens + login sessions, written with `0600`) and `data/` (chat history). Keep them private.
- You stay signed in across server restarts (sessions persist for 30 days, matching the login cookie).
- Message avatars are always shown; the old "Show avatars" setting was removed.
- Reactions from other people stream in only when your bot is an **admin** in that chat (Telegram limitation), and bots can never be admins of 1:1 chats — so reactions only work in groups/channels where the bot is admin. Bot-set reactions apply instantly on your side.
- `t.me` links and `@mentions` in messages open the target chat or profile inside the app; `Ctrl+F`/`Ctrl+K` focuses search.
- Message/people search covers history already loaded by the app — the Bot API has no server-side search.
