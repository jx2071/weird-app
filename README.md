# 奇怪的APP

Online board and card games to play with friends in the browser, live at https://xjy.nyc. Make a room, share its 6-digit code or link, and play. No accounts: each browser is one player, and anyone who joins after the seats are full watches.

| Game | Players | Path |
|---|---|---|
| 象棋 Chinese chess | 2 | `/game/chinesechess` |
| 西洋棋 Chess | 2 | `/game/chess` |
| 德州撲克 Texas Hold'em | 2–9 | `/game/holdem` |
| 寶石 Gems (a gem-trading card game) | 2–4 | `/game/gems` |
| 麻將 Jiaxing mahjong (嘉興 house rules) | 4 | `/game/mahjong` |

Every room has chat, with a message history and messages that cross the screen as 弹幕. The site is in English and Traditional Chinese.

## Running it

Needs Node 22 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:5180. The client runs on Vite and the game server on port 3101.

| Command | What it does |
|---|---|
| `npm run dev` | Client and server with live reload |
| `npm test` | Rules and server tests (Vitest) |
| `npm run typecheck` | Type checks all three packages |
| `npm run build` | Type checks, then builds the client |
| `npm start` | Serves the built site from http://localhost:3101 |
| `npm run art` | Redraws the Chinese chess board and pieces (`art/build.mjs`); `node art/chess.mjs` does the chess pieces |

`HOST=0.0.0.0 npm start` lets other devices on your network join. To play both sides yourself, use a normal and a private window.

## How it fits together

An npm workspace with three packages:

- **`shared`**: the rules of every game, as plain tested functions, and the Socket.IO event types the client and server share.
- **`server`**: Node, Express and Socket.IO. Each room or table lives in memory and runs its game (`server/src/rooms`, with poker, gems and mahjong in their own folders). Restarting the server ends every game.
- **`client`**: React and Vite. Pages in `client/src/pages`, each game's board in its own folder, a 3D landing page in `client/src/home`.

Rooms and tables:

- The first person in is the host. The host picks the settings, starts the game, and can remove people from the waiting room, or during a game anyone who has been away.
- A player counts as away after 2 minutes offline. Reloading or reconnecting before then keeps their seat.
- Public rooms appear on `/rooms`, which also has an admin view.

Configuration is in `server/src/config.ts`. These can be set from the environment:

| Variable | Default |
|---|---|
| `PORT` | `3101` |
| `HOST` | `127.0.0.1` |
| `ADMIN_ACCOUNT` | set on the server |
| `ADMIN_PASSWORD_HASH` | the scrypt hash in `config.ts` |

## Deploying

`./deploy.sh` tests, builds and updates https://xjy.nyc. Deploying restarts the server, which ends any games in progress. The script's health check runs 3 seconds after the restart, so a slow start can report a failure while the site is fine.

## Credits

- Room controls (top bar buttons, tabs, switches, dialogs) are Liquid Glass UI components (MIT, github.com/bilalgursen/liquid-glass), copied unchanged into `client/src/components/liquid-glass/`. Don't edit those files; style them through their props and `bg-*`/`text-*` classes. They need Tailwind v4, which the client loads for them, and they are why the client's `tsconfig.json` turns off `noUncheckedIndexedAccess`.
- The look was redesigned with unslop by Damir Sokolovsky (@heydamir, CC BY 4.0).

## License

MIT, see [LICENSE](LICENSE).
