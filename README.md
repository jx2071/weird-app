# 奇怪的APP

Two-player online board games: Chinese chess (象棋) and chess (西洋棋). React client, Node and Socket.IO server, shared rules. Needs Node 22+.

Each room hosts one game. The server runs a game through an engine in `server/src/rooms/engines.ts`, so a new game needs its rules in `shared`, an engine, and a board in the client. In chess the red seat plays White.

- `npm install`, then `npm run dev` and open http://localhost:5180
- The landing page is `/`, the game is `/game/chinesechess`
- `npm test` runs the rules and server tests
- `npm run build`, then `npm start` serves everything from http://localhost:3101
- `HOST=0.0.0.0 npm start` lets other devices on your network join
- `npm run art` redraws the Chinese chess board and pieces from `art/build.mjs`, and `node art/chess.mjs` the chess pieces
- The room's controls (top bar buttons, Undo/Resign, the 2D/3D tabs, the switches and the confirm dialogs) are Liquid Glass UI components (MIT, github.com/bilalgursen/liquid-glass), copied unchanged into `client/src/components/liquid-glass/`. Do not edit those files; style them through their props and `bg-*`/`text-*` classes. They need Tailwind v4, which the client loads for them, and they are why the client's `tsconfig.json` turns off `noUncheckedIndexedAccess`.
- The room's look was redesigned with unslop by Damir Sokolovsky (@heydamir, CC BY 4.0).

The first two people in a room play. Anyone after that watches.

Each browser counts as one player. To try both sides yourself, use a normal and an incognito window.

Rooms live in server memory, so restarting the server ends all games.

## Deploying

`./deploy.sh` tests, builds and updates https://xjy.nyc.
