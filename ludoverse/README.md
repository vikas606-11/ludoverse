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
shared/      config.ts (ALL rules)  engine.ts (pure reducer)  ai.ts  board.ts  types.ts
server/      index.ts (Socket.IO rooms, turn authority, /health, graceful shutdown)
  config/        env-based settings
  services/      match-service.ts (records finished games)
  repositories/  dynamodb-match-repository.ts (AWS) · file-match-repository.ts (local dev)
client/      React UI
tests/       engine + match-service tests
terraform/   bootstrap/ (state bucket, GitHub OIDC)  modules/  environments/prod/
.github/     ci.yml · deploy.yml · terraform.yml
scripts/     deploy, build-push, status, failure-test, load-test, destroy, destroy-check
Dockerfile
```
## Notes
- Online: room codes, host start, server-validated actions, seat tokens in localStorage for reconnection;
  if a player is offline on their turn the computer plays for them until they return.
- Match history (`GET /api/matches`) goes to DynamoDB when `MATCH_TABLE` is set, otherwise to `server/data/matches.json`.
- Styling is hand-written CSS and animations are CSS-based (no Tailwind / Framer Motion dependency).

## Rules summary
Powers: Lightning (20) · Shield (15, per token) · Attack (25) · Double Dice (30) · Teleport (40) · Energy Restore (free, 2 uses) · Extra Turn (35).
Energy: +5 per turn, +10 per capture, +15 energy tile, +10 token home, streak and comeback bonuses. All values in `shared/config.ts`.
Game phases (FSM): roll → pick (Double Dice) → move → act → end → next player; powers allowed any time on your turn.
Not included: Tailwind/Framer Motion (CSS used instead), Playwright tests.

## Docker
```bash
docker build -t ludoverse .
docker run --rm -p 3001:3001 ludoverse     # http://localhost:3001  (health: /health)
```

## AWS: Spot + Auto Scaling, no downtime

```
Internet -> ALB (2 AZs, sticky cookie, /health checks)
              -> ASG  1 On-Demand base + Spot above it (4 instance types, price-capacity-optimized,
                       Capacity Rebalancing, ELB health checks, CPU target tracking)
                    -> Docker container pulled from ECR (instance profile, IMDSv2)
              -> DynamoDB (match history, TTL 90d)    -> CloudWatch Logs (/ludoverse-prod/app)
```
Instances are disposable: no local state, image comes from ECR, a Spot reclaim only removes one of >= 2 instances
and the ASG launches a replacement. The On-Demand base instance keeps one server up even if every Spot pool is reclaimed.

### Prerequisites
AWS CLI configured, Terraform >= 1.10, Docker, (optional) `hey` for load tests. Default region `ap-south-1` (`export AWS_REGION=...` to change).

### Deploy
```bash
./scripts/bootstrap.sh                 # once: remote state bucket (GITHUB_REPO=owner/repo adds a CI/CD role)
cp terraform/environments/prod/terraform.tfvars.example terraform/environments/prod/terraform.tfvars   # set budget_email
./scripts/deploy.sh                    # ECR -> build+push image -> everything else
./scripts/status.sh                    # instances, Spot vs On-Demand, health
```
Open the `alb_url` printed at the end. Targets become healthy in about 3-5 minutes.

### Evidence for your write-up (one-week run)
1. Screenshots: ASG mixed-instances policy, target group (healthy), EC2 list (Spot + On-Demand), app at the ALB URL.
2. `./scripts/failure-test.sh` terminates a Spot instance and prints `/health` every second; screenshot it plus the ASG Activity tab.
3. `./scripts/load-test.sh 300 200` then screenshot scale-out / scale-in.
4. CloudWatch log group `/ludoverse-prod/app` and `curl $ALB/api/matches` (DynamoDB-backed).

### Update the app
Push to `main` (deploy.yml builds, pushes, and starts a rolling instance refresh), or run `./scripts/build-push.sh`
and start an instance refresh from the ASG console.

### CI/CD setup
Run bootstrap with `GITHUB_REPO=owner/repo`, then in the repo set secret `AWS_DEPLOY_ROLE_ARN` (bootstrap output
`github_role_arn`) and variable `TF_STATE_BUCKET`. The role defaults to AdministratorAccess: fine for a one-week
project, scope it down for anything long-lived. Add required reviewers to a GitHub environment named `production`
to gate manual apply/destroy.

### Destroy
```bash
./scripts/destroy.sh          # terraform destroy + leftover check (screenshot your evidence first)
```
Then check Billing the next day. The state bucket from bootstrap stays (cents per month); remove it with
`terraform -chdir=terraform/bootstrap destroy -var force_destroy_state_bucket=true`.

### Rough cost, 7 days (verify in the AWS pricing calculator)
ALB ~$4-6, 1 On-Demand t3.small ~$3.5, 1 Spot ~$1-2, public IPv4 ~$1-2, DynamoDB/logs pennies. About $10-15 total.

### Known limitations (read before demoing)
- **Online rooms live in memory on one instance.** The ALB sticky cookie keeps each browser on one instance, but two
  players joining the same room code can land on different instances ("Room not found"), and a Spot reclaim drops the
  rooms on that instance (players reconnect, but the room is gone). Local multiplayer and Player-vs-Computer run in the
  browser and are unaffected. The proper fix is shared room state plus the Socket.IO Redis adapter (ElastiCache);
  until then, demo failover with the PvC/local modes and `/api/matches`, and run online play on one instance.
- Instances sit in public subnets (SG admits only the ALB) to avoid NAT gateway cost. Use private subnets + NAT for anything real.
- HTTP only. Add an ACM certificate and a 443 listener if you have a domain.
