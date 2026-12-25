# LudoVerse 2.0 — Validation report

**Local validation:** 24–25 December 2026  
**AWS demo validation:** 25 December 2026 (Mumbai, ap-south-1)  
**Released source:** [16ca934](https://github.com/vikas606-11/ludoverse/commit/16ca934544b2a16b2cd777ace7d1908add39481f)  
**Image tag:** `16ca934544b2-51631507444-3`

Results below are a dated record. They are not continuous monitoring, proof of a production SLA or a guarantee of future Spot capacity.

## 1. Release and infrastructure validation

| Check | Result | Evidence |
| --- | --- | --- |
| TypeScript typecheck, Vitest, Vite production build | PASS — 48 tests in 5 test files | [Successful release workflow](https://github.com/vikas606-11/ludoverse/actions/runs/51631507444) and test summary |
| Dependency audit | PASS at high severity threshold | Release job; this is not a security certification |
| Docker image build/runtime smoke test | PASS | GitHub Actions runner; no local Docker required |
| OIDC authentication and ECR push | PASS | Release job after exact immutable subject correction |
| Terraform schema checks | PASS | CI on [PR #2](https://github.com/vikas606-11/ludoverse/pull/2) |
| Terraform plan and apply | PASS | Existing ECR refreshed; reviewed full plan had 24 additions, no changes or deletions; deployment confirmed through AWS |
| Hosted browser gameplay | Operator-confirmed gameplay on hosted demo | Scope of gameplay test not independently recorded |

The first publish attempts failed with missing modules from disconnected UI duplicates, then an OIDC trust mismatch. The duplicated sketches were removed from the compiled tree; the archived prototypes remain in `docs/ui-prototype`. The corrected role kept an ECR-only policy and matched the production environment's immutable repository identity. The final workflow completed successfully.

## 2. Live AWS deployment evidence

| Component | Observed result on 25 December |
| --- | --- |
| ALB | Active, internet-facing, HTTP listener on port 80, forwards to application port 3001 |
| Target group | 2 / 2 healthy; health check path `/health`, expected HTTP 200 |
| Auto Scaling group | Min 2, desired 2, max 3; both instances InService and Healthy |
| On-Demand EC2 | 1 × `t3.small` in ap-south-1a, running, status checks passed |
| Spot EC2 | 1 × `t3.small` in ap-south-1b, running, status checks passed; active fulfilled Spot request |
| DynamoDB | `ludoverse-prod-rooms` and `ludoverse-prod-matches` ACTIVE, pay-per-request |
| CloudWatch Logs | Two application streams; startup and metrics with `dependencyReady: true` and no sync errors in the observed pre-game log window |
| Access | ALB HTTP restricted to operator-approved IPv4 /32; no public unrestricted access |

AWS control-plane checks used DescribeLoadBalancers, DescribeListeners, DescribeTargetHealth, DescribeAutoScalingGroups, DescribeInstances, DescribeInstanceStatus, DescribeTable and CloudWatch Logs queries. Read-only Systems Manager smoke commands independently checked both running containers and returned the exact released image tag.

| Request (local HTTP on each live EC2 instance) | On-Demand | Spot |
| --- | --- | --- |
| `GET /` | 200, LudoVerse homepage HTML | 200, LudoVerse homepage HTML |
| `GET /health` | 200, `status: ok`, `storage: dynamodb` | 200, `status: ok`, `storage: dynamodb` |
| `GET /ready` | 200, `ready: true` | 200, `ready: true` |
| Running container | Healthy | Healthy |

External browser access could not be independently verified from outside the configured IP allowlist. The operator subsequently confirmed the game works and captured EC2 and Spot request screenshots. Full gameplay across separate servers, live instance-loss/reconnect, measured recovery time and cloud performance remain open tests. See the [screenshot evidence gallery](screenshots/README.md).

## 3. Earlier local validation (24 December)

| Check | Result |
| --- | --- |
| Vitest (earlier baseline, before restoring the full test set) | PASS — 35 tests in 4 files; superseded by 48 in 5 files |
| Production-only dependency install and Node start | PASS — /health, /ready and frontend responded |
| Two independent Node servers against DynamoDB Local | PASS — room creation/join/start/action propagated; invalid turn and stale revision rejected |
| Abrupt game server termination (SIGKILL) | PASS — same seat token accepted on surviving server; last committed game and revision restored before subsequent actions |
| Winning transaction | PASS — game-over snapshot and one completed match record persisted |
| Vite development WebSocket proxy | PASS — connected and created room over same-origin dev proxy |
| Terraform formatting | PASS — Terraform 1.10.5 fmt check |
| Initial provider validation and Docker on local workstation | Initially blocked/unavailable; later CI validation and Docker smoke completed |

The integration harness used real DynamoDB Local v1.25.1 and independent Node.js processes, not AWS regional failure tests.

```text
PASS cross-server room creation, start, action, authorization and stale-action rejection
PASS abrupt server loss: reconnect on surviving server with exact committed state
PASS winning room state and match history committed together
PASS same-origin Vite WebSocket proxy
```

### Small local benchmark

One server, DynamoDB Local, five concurrent two-player rooms, 20 paced legal actions per room.

| Metric | Observed |
| --- | ---: |
| Room workloads completed/requested | 5 / 5 |
| Accepted game actions | 100 |
| Failed room workloads | 0 |
| Elapsed | 5.08 s |
| Median action acknowledgement | 22.1 ms |
| p95 action acknowledgement | 53 ms |

Acknowledgement measured server validation, write and return to sender; it excluded remote peer polling delay, rendering and internet latency. This is not an AWS latency or capacity guarantee.

## 4. Independent local retest (25 December)

The released application source was typechecked, tested and built again independently. The production server was started with memory storage, and the local HTTP and WebSocket workload was exercised. These are local results, not live AWS capacity measurements.

| Check | Result |
| --- | --- |
| TypeScript typecheck | PASS |
| Vitest | PASS — 48 tests in 5 files |
| Vite production build | PASS |
| HTTP GET /, /health, /ready | 200 on each |
| Production JS and CSS assets | 200 on both |
| Health and readiness | `status: ok`, `storage: memory`, `ready: true` |
| Local workload | 5 of 5 rooms completed; 100 accepted actions; 0 failed workloads |
| Elapsed workload time | 4.71 s |
| Action acknowledgement p50 | 2.9 ms |
| Action acknowledgement p95 | 34.2 ms |

The workload command (against a locally running production server on port 3197) was:

```bash
npm run typecheck
npm test
npm run build
npm run load:games -- http://127.0.0.1:3197 5 20
```

Acknowledgement timing is not end-to-end browser, internet or DynamoDB latency. The independent external browser could not access the hosted URL; local browser automation was also unavailable because the browser executable was missing. AWS connector access required reauthentication, so a fresh cloud control-plane check was not completed during this retest. The previously observed AWS results above remain a dated record.

The [successful documentation CI](https://github.com/vikas606-11/ludoverse/actions/runs/51749286732) separately confirmed both application and Terraform jobs passed. The [evidence gallery](screenshots/README.md) includes actual release and CI captures plus sanitized operator EC2 and Spot captures.

## 5. Remaining production gates

- Run two-client hosted tests to establish cross-instance room propagation and reconnect behavior with recorded revisions.
- Conduct a controlled Spot termination experiment with no real users, measuring disconnect/reconnect time, committed game-state recovery and replacement health.
- Measure cloud load and costs with actual concurrent rooms and compare against a comparable On-Demand baseline. No AWS concurrency ceiling or percentage cost savings has been established.
- Validate HTTPS/WSS on a domain; add abuse protection, account/privacy controls, backups, alarms and a recovery runbook before public launch.
- Keep Terraform's actual deployment variables (image tag, max size, allowlist and OIDC subject) persisted in private local configuration, and verify costs. If tearing down, review a destroy plan and check billing afterward.

## 6. Evidence hygiene

Save sanitized screenshots per [the evidence gallery and checklist](screenshots/README.md). Never commit live credentials, browser auth URLs, Terraform plans/state, private IP allowlists, AWS account IDs, ARNs, billing details or private player data. Do not label an AWS console screenshot as a load test or failover result unless the actual experiment was performed.

The project is a deployed and verified portfolio demo. Its production resilience and scale claims must follow measured evidence, not assumed properties of cloud services.
