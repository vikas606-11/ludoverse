# LudoVerse 2.0 — The Power Board

A cloud-native, turn-based Ludo-inspired game with strategic energy-based powers, local multiplayer, a rule-based computer opponent, and real-time online multiplayer. LudoVerse uses shared, durable game state and replaceable application servers to explore a practical distributed-systems problem: keeping a multiplayer game recoverable when a compute instance disappears.

## Project status

**AWS demo deployed and validated on 25 December 2026.** The operator confirmed gameplay works. The deployment is a restricted HTTP demo, not a public commercial service; availability and instance counts can change after this dated verification.

| Verification | Result |
| --- | --- |
| TypeScript, Vitest and production build | Passed — 48 tests across 5 files |
| GitHub Actions release workflow | [Successful release](https://github.com/vikas606-11/ludoverse/actions/runs/51631507444) |
| AWS compute | 2 healthy `t3.small` instances: 1 On-Demand + 1 Spot |
| Application Load Balancer | Active, 2 healthy targets |
| HTTP smoke tests on both servers | `/`, `/health`, `/ready` — HTTP 200 |
| DynamoDB | Rooms and match history tables active |
| Live Spot-interruption recovery and cloud load benchmark | Not yet measured |

The deployed immutable image tag was `16ca934544b2-51631507444-3`. Use the validation report for the evidence, test scope and limitations.

## Why this project?

A conventional single-server game loses its in-memory rooms when the server fails. LudoVerse separates the game rules and durable room state from the replaceable Node.js instances. Its original contribution is the combination of a power-based turn-based game and an independently deployable, cost-aware multiplayer architecture, not a claim that Ludo, Spot, DynamoDB or load balancing are new inventions.

- **Gameplay:** energy management and powers alongside local play, computer opponents and online rooms.
- **Distributed state:** server-authoritative dice and actions, optimistic concurrency, committed revisions, guest seat tokens and reconnect snapshots.
- **Resilience:** an On-Demand baseline plus interruptible Spot capacity across two Availability Zones, with health checks and replacement through Auto Scaling.
- **DevOps:** automated tests, container smoke tests, immutable ECR releases, GitHub OIDC authentication and reviewed Terraform changes.
- **Operations:** CloudWatch application metrics/logs, DynamoDB dependency readiness and resource cleanup instructions.

## Architecture

```mermaid
flowchart TD
    Player[Browser / Socket.IO] --> ALB[Application Load Balancer]
    ALB --> OD[EC2 On-Demand - AZ A]
    ALB --> Spot[EC2 Spot - AZ B]
    OD --> Rooms[(DynamoDB rooms)]
    Spot --> Rooms
    OD --> Matches[(DynamoDB matches)]
    Spot --> Matches
    OD --> Logs[CloudWatch Logs]
    Spot --> Logs
    GH[GitHub Actions - CI and release] --> ECR[Amazon ECR immutable image]
    ECR -. container pull .-> OD
    ECR -. container pull .-> Spot
    TF[Terraform - operator plan/apply] -. infrastructure .-> ALB
    TF -. launch template and ASG .-> OD
    TF -. launch template and ASG .-> Spot
    TF --> State[(S3 remote state + lock)]
```

| Layer | Technology |
| --- | --- |
| Frontend | React, TypeScript, Vite, Zustand |
| Backend | Node.js 24, Express, Socket.IO |
| Game logic | Shared TypeScript rules and reducer |
| Durable storage | Amazon DynamoDB (memory fallback for local development) |
| Build and image | GitHub Actions, Docker, Amazon ECR |
| Infrastructure | Terraform, VPC, ALB, EC2 mixed-instance Auto Scaling |
| Access and observability | IAM/OIDC, Systems Manager, CloudWatch |

At initial deployment Auto Scaling was configured with min 2, desired 2, max 3 and an On-Demand base of 1. Both healthy instances serve traffic simultaneously; the On-Demand instance is not an idle standby. Spot capacity and uninterrupted reconnect behavior are not guaranteed. See [architecture decisions](docs/ARCHITECTURE.md).

## Run locally

Requires Node.js 24 and npm. No AWS account or local Docker is needed for the basic development experience.

```bash
git clone https://github.com/vikas606-11/ludoverse.git
cd ludoverse
npm ci
npm run typecheck
npm test
npm run dev
```

Open http://localhost:5173. With no database configuration, rooms and completed-match history are local to one process (development only). In production, set both `ROOM_TABLE` and `MATCH_TABLE` to the appropriate DynamoDB tables.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite + Node development |
| `npm run typecheck` | TypeScript check |
| `npm test` | Automated game and repository tests |
| `npm run build` | Production client bundle |
| `npm start` | Production Node server (after build) |
| `npm run test:distributed` | Two servers + DynamoDB Local, crash and rejoin |
| `npm run load:games -- http://localhost:3001 5 20` | Bounded game-action benchmark on your own app |

Optional distributed testing with Docker:

```bash
docker compose up -d ddb
npm run test:distributed
docker compose down -v
```

The test demonstrates process-loss recovery against DynamoDB Local; it is not evidence of live AWS Spot interruption recovery.

## Deploy to AWS without installing Docker on Windows

1. Install Git, AWS CLI v2 and Terraform; authenticate using an authorized non-root identity.
2. Create the Terraform bootstrap state bucket and scoped GitHub OIDC publishing role.
3. Initialize the production stack's remote backend and provision ECR once.
4. Run **Publish release image** on GitHub Actions (main, production environment). GitHub builds, validates, smoke-tests and pushes the container to ECR. No local Docker required.
5. Save the exact immutable release tag, review a full Terraform plan and apply it.
6. Verify the two targets, application readiness, logs and access from the approved network. Retrieve the URL with `terraform -chdir=terraform/environments/prod output -raw alb_url`.

The release publisher is intentionally ECR-only. Infrastructure deployment and rollback are operator-controlled, not automatic on every commit.

**Important:** Unrestricted public HTTP access is not enabled. Temporary HTTP demos allow approved IPv4 /32 addresses only. Before broader access, configure a domain, ACM/HTTPS, abuse controls, monitoring and backups. Paid AWS resources continue to incur charges while running.

## Gameplay and protocol

Powers: Lightning (20), Shield (15 per token), Attack (25), Double Dice (30), Teleport (40), Restore (free twice), Extra Turn (35). Rule configuration lives in `shared/config.ts`. Online dice are generated by the server; stale or duplicate actions are rejected using game revisions. Reconnect uses the original seat token and authoritative snapshot.

The game supports guest play; separate classic-only mode, permanent account identities, ranked matches, tournaments and difficulty selection are not implemented.

## Repository guide

| Directory | Role |
| --- | --- |
| `client/` | React game UI |
| `server/` | Authoritative online game and persistence |
| `shared/` | Common game configuration, types and rules |
| `tests/` | Automated tests |
| `scripts/` | Integration, load, deploy and troubleshooting helpers |
| `terraform/` | Bootstrap, production environment and reusable modules |
| `.github/workflows/` | CI and manually triggered image publishing |
| `docs/` | Engineering, deployment and validation documentation |

- [Complete AWS deployment and operations guide](docs/DEPLOYMENT.md)
- [Architecture and engineering decisions](docs/ARCHITECTURE.md)
- [Validation report and deployment evidence](docs/VALIDATION.md)
- [Screenshot checklist and portfolio evidence](docs/screenshots/README.md)

## Next milestones

Controlled live Spot loss/reconnect testing, real cloud load and cost measurement, HTTPS, alarms, privacy and account/abuse hardening. The current hosted demo is a working portfolio deployment; it does not claim zero downtime, a production SLA, a measured concurrency ceiling, or guaranteed savings.
