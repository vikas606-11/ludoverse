# LudoVerse – The Power Board

Classic 4-token Ludo + an energy/power system. Crypto-secure dice (`crypto.getRandomValues`, rejection sampling), server-authoritative online play, step-by-step animations, Zustand store. React + TypeScript client, Node/Express/Socket.IO server,
and a pure TypeScript game engine shared by both (so the server validates every move).

## Run locally
```bash
npm install
npm run dev        # client http://localhost:5173  ·  server http://localhost:3001
```
Open the client URL. Local multiplayer and Player-vs-Computer need no server; Online needs `npm run dev` (both run together).
Other devices on your Wi-Fi can open `http://<your-ip>:5173` and join your room.

Production: `npm run build && npm start` (server serves `dist/` on port 3001, or `PORT`).
Requires Node 20+. Tests / typecheck: `npm test`, `npm run typecheck`.

## Structure
```
shared/   config.ts (ALL rules)  engine.ts (pure reducer)  ai.ts  board.ts (board geometry)  types.ts
server/   index.ts  Socket.IO rooms, turn authority, reconnect, bot-takeover, match history (JSON)
client/   src/App.tsx (screens)  Game.tsx  Board.tsx  Online.tsx  hooks.ts  sfx.ts  styles.css
tests/    engine.test.ts
```
## Notes
- Online: room codes, host start, server-validated actions, seat tokens in localStorage for reconnection;
  if a player is offline on their turn the computer plays for them until they return.
- Match history is stored in `server/data/matches.json` (`GET /api/matches`). Swap `saveMatch` for PostgreSQL/Supabase when needed.
- Styling is hand-written CSS and animations are CSS-based (no Tailwind / Framer Motion dependency).

## Rules summary
Powers: Lightning (20) · Shield (15, per token) · Attack (25) · Double Dice (30) · Teleport (40) · Energy Restore (free, 2 uses) · Extra Turn (35).
Energy: +5 per turn, +10 per capture, +15 energy tile, +10 token home, streak and comeback bonuses. All values in `shared/config.ts`.
Game phases (FSM): roll → pick (Double Dice) → move → act → end → next player; powers allowed any time on your turn.
Not included: Tailwind/Framer Motion (CSS used instead), PostgreSQL/Supabase (JSON match history), Playwright tests.
