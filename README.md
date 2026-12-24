# LudoVerse 2.0 — The Power Board

A turn-based Ludo-inspired game with energy and strategic powers, local play, a rule-based AI opponent, and server-authoritative online multiplayer. This edition focuses on surviving the loss of a game server without losing committed game state.

## Start here

- **[AWS Spot/Terraform deployment guide](docs/DEPLOYMENT.md)** — Windows PowerShell first, from setup to teardown.
- **[Architecture and engineering decisions](docs/ARCHITECTURE.md)** — consistency, recovery and trade-offs.
- **[Validation report](docs/VALIDATION.md)** — measured results, remaining limitations and release gates.

Requires Node.js 24, npm, and (for container/cloud steps) Docker. No AWS account is required for local development:

```sh
npm ci
npm run typecheck
npm test
npm run dev
```

Open http://localhost:5173. Without a database configuration, online rooms and match history are local to one process. This is development mode only. With both `ROOM_TABLE` and `MATCH_TABLE` configured, active state and results use DynamoDB.

## Test distribution without paying for AWS

Start DynamoDB Local in Docker, create its disposable tables, and run the automated two-server crash/recovery test:

```sh
docker compose up -d ddb
npm run test:distributed
docker compose down -v
```

For a manual two-container browser demo:

```sh
docker compose up -d ddb
npm run db:local
docker compose --profile demo up -d --build app-a app-b
```

Open http://localhost:3001 and http://localhost:3002 in separate tabs. Create a room on A, join from B, start a game, and make a move. Stop A and confirm B is still functioning. To resume the original player automatically in a browser, use a real single-host load balancer or run the integration test, which explicitly reconnects the original seat token on server B; the two ports intentionally have separate browser storage origins. Restart `app-a` to recover the original tab with the same room state. Run `docker compose --profile demo down -v` to clear the disposable database.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite + Node development |
| `npm run typecheck` | TypeScript check |
| `npm test` | Game, repository contract and match tests |
| `npm run build` | Production client bundle |
| `npm start` | Production Node server (serves dist) |
| `npm run test:distributed` | Two independent Node servers + real local DynamoDB; crash and rejoin |
| `npm run load:games -- http://localhost:3001 5 20` | Bounded game-action benchmark on own local app |
| `docker build -t ludoverse:local .` | Container build |

## Game rules and transport

Powers: Lightning (20), Shield (15 per token), Attack (25), Double Dice (30), Teleport (40), Restore (free twice), Extra Turn (35). Rule configuration is in `shared/config.ts`; dice are server-generated using a secure random source online. The existing Power Board experience is retained. Separate classic-only mode, account-based ranked matches, tournaments and difficulty selection are not implemented.

WebSocket-only Socket.IO uses a same-origin proxy in development and same-origin production URLs. Connections are transient; a 256-bit seat token is kept in the tab's session storage and only its hash is stored in the database. Clients send their last known game revision; stale or duplicate actions are rejected. After reconnect, the server sends a full authoritative snapshot.

## Cloud deployment

```text
Browser ── HTTP(S)/WebSocket ── ALB (two AZs)
                               │
                     EC2 mixed Auto Scaling group
                        │               │
                On-Demand base      Spot capacity
                        └──────┬────────┘
                               │
                 DynamoDB active rooms + match history
                 ECR immutable image; CloudWatch logs
                 Terraform remote state; AWS Budgets
```

Default desired capacity is two (one On-Demand baseline, one Spot if available). No guarantee of uptime or a fixed Spot capacity. Public exposure requires an issued ACM certificate; temporary HTTP mode is restricted to explicitly configured IPv4 /32 addresses. This is a portfolio/demo architecture, not a fully hardened commercial gaming service.

The original ZIP included a duplicate nested project and unfinished UI prototypes. The nested duplicate (verified identical wherever its source files existed in the outer version) and Git history are not part of this clean release; prototype UI source is retained in `docs/ui-prototype` but not shipped in the live app or compiled.

No AWS resources were provisioned during this upgrade.
