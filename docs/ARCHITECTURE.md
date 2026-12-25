# Engineering decisions — LudoVerse 2.0

## Deployed architecture (25 December 2026)

The initial Mumbai deployment was verified with one healthy On-Demand `t3.small` in ap-south-1a and one healthy Spot `t3.small` in ap-south-1b. The ASG's min/desired/max were 2/2/3, base On-Demand capacity was 1, and capacity above the base was Spot. The ALB forwarded HTTP port 80 to healthy port 3001 targets. Both nodes ran the same immutable ECR release; both returned HTTP 200 for the homepage, health and readiness. This is a dated snapshot, not a permanently guaranteed fleet configuration.

Both servers actively serve traffic, not a primary/standby arrangement. If Spot capacity is interrupted, its connections can disconnect; the load balancer routes new traffic to remaining healthy targets, Auto Scaling attempts replacement, and durable committed state supports reconnect. A live forced-interruption experiment with a player connected to the interrupted target is still pending. The local DynamoDB integration test demonstrates process-loss recovery only.

The demo's ALB HTTP ingress is restricted to an approved operator IPv4 /32; the instance security group allows port 3001 only from the ALB. DynamoDB rooms and matches were active. See [validation evidence](VALIDATION.md) and [deployment runbook](DEPLOYMENT.md). A public launch needs HTTPS and further security/availability testing.

## The failure we fixed

The original backend stored active rooms in a JavaScript Map. A load balancer could route two players in the same room to different hosts, and losing one host meant losing its rooms. Sticky sessions cannot make independent users share a server and cannot recover RAM lost on termination.

## Shared durable room state

Each room has a random ID, human-readable code, seats, server-side token hashes, connection leases, a game state, a storage version, a game revision, and a logical expiry timestamp. Each active room is a single DynamoDB item; match results live in a separate table. The room partition key is code. A conditional create prevents collisions, and writes check room ID, expected version and expiry.

The game action path is:

1. Browser sends an action and the game revision it last received.
2. Node validates the payload, seat binding, lease and current player's turn.
3. The authoritative reducer computes a candidate state, with a server-side dice result.
4. A conditional DynamoDB Put commits only if no competing change has advanced the storage version.
5. The winning action commits the room and a match result in a single transaction.
6. Only a committed snapshot is acknowledged. Other server processes read the room on a bounded polling loop and broadcast new state to their local connected players. Clients reject older snapshots.
7. On crash or reconnect, the token is checked against its hash and a fresh socket binding replaces the old one. Leases time out after 30 seconds; peers can drive the disconnected seat's AI. Explicit disconnection can allow takeover sooner. No guarantee that a returning player sees exactly the pre-disconnect state if AI has legitimately acted.

Storage versions protect all writes, including presence updates; game revisions advance only on game transitions. This avoids rejecting a move only because a heartbeat changed. A later retry with the old game revision cannot reroll or spend the same energy again. Losing an acknowledgement is handled by reconnecting and reading authoritative state, not automatically replaying the action. This is optimistic concurrency, not an exactly-once delivery guarantee.

## Why DynamoDB rather than Redis for this edition?

| Choice | Advantages | Limitations |
| --- | --- | --- |
| DynamoDB conditional writes + bounded polling | Existing dependency and AWS service, durable commits, pay-per-request, no additional always-on cache fleet or cross-server messaging dependency | Network round trips, ~1 second remote update cadence plus processing/animation, per-room read/write costs, large snapshots cost more, regional dependency |
| Redis with Socket.IO Redis adapter | Lower broadcast latency and lower repeated polling cost at sufficient scale | Need Redis state writes, concurrency, HA/failover, delivery recovery and durable history; recurring cache costs; adapter alone is not a database |
| Single game server | Lowest complexity | Active state and availability bottleneck |

The server polls only rooms that have local connected sockets (one read per room per server per polling interval, bounded batches of 20). No table scan. Presence leases are renewed about every ten seconds. Rooms logically expire after 24 hours of inactivity; TTL deletion can happen later. Match results expire after 90 days. A completed match row uses a unique room ID. No cross-region disaster recovery or backup/PITR is configured for this short demo.

Room state is a full JSON snapshot, including up to 300 log entries. Monitor item size, consumed read/write request units and latency. DynamoDB has a 400 KiB item limit; current game state is bounded but must be reassessed if rules/history expand. History uses a single partition key for recent lookups; shard or design separate indexes if traffic warrants it. Polling is a deliberately conservative design for turn-based play, not a design for fast-action multiplayer.

## Runtime and security

- WebSocket transport only; ALB sticky sessions removed. Reconnecting may land on any server.
- Guest seat authentication: random tokens, hashes at rest, sessionStorage per tab, stale connection revocation. No user accounts, password storage, permanent player identities or ranked economy.
- Server checks valid action types and legal power IDs, turns, revisions, seat ownership, payload sizes and per-socket rate. A socket can bind to only one room at a time. No untrusted frontend dice values are used.
- Browser origin checked against the host or configured HTTPS origin. Native clients can omit Origin, so this does not replace authentication or abuse prevention.
- Restricted ALB CIDRs for HTTP demo; HTTPS listener option; target security group allows only ALB app traffic. No SSH ingress; use SSM if authorized. EC2 has a scoped instance profile and IMDSv2; Docker runs as non-root.
- Initial DynamoDB table readiness is checked before accepting traffic. /health is local process liveness; /ready is a cached dependency status probe. ALB uses /health so a shared dependency outage does not trigger unnecessary replacement of every server.
- SIGTERM stops accepting changes and waits briefly for in-flight writes. Abrupt loss still relies on committed durable state and reconnection.
- CloudWatch logs per-process connections, local room count, accepted/rejected actions, sync errors, readiness and memory each minute. These are cumulative counters and local counts; room counts across hosts may double-count shared rooms.
- Match history API returns guest display names and completed-game stats. Do not use real names or sensitive data in a public demo. Guest display names are not verified identities.
- Per-connection throttles are not distributed IP abuse controls. Before a broad public launch, add WAF/rate limiting, quotas for room creation by authenticated account, privacy policy, backup/PITR, alarms, monitoring and review CORS/origin/content-security rules. Protect and rotate tokens on any account integration.
- Public subnets with public IPv4 are intentional to avoid NAT gateway cost for a temporary demo; application security group restricts inbound. Private subnets and VPC endpoints/NAT are a later production hardening decision.

## Release and recovery

The Docker runtime includes its required TypeScript loader in production dependencies. Node 24 serves a pre-built Vite client. ECR tags are immutable. Terraform controls the launch-template image tag, so there is no mutable 'latest' race. GitHub Actions verifies TypeScript, tests, distributed crash recovery, a container startup smoke test and Terraform configuration. GitHub OIDC release publishing uses a production environment and an ECR-only policy; the successful hosted release confirmed that flow. Terraform apply/destroy is deliberately operator-run. The initial OIDC trust mismatch was fixed by matching GitHub's immutable repository subject exactly; retain the corresponding bootstrap variable in local configuration so a subsequent apply does not revert the trust.

If deploying incompatible game schemas, do not roll old and new servers together. This release changes the room protocol and revokes old saved session format. Future upgrades should version room payload schemas, maintain backward compatibility or drain old rooms before release. Keep known-good tags and use Terraform to restore a previous tag; verify application compatibility, rolling refresh and target health.

## Remaining engineering evidence

- Run browser tests for local vs AI vs online with varied sizes and accessibility.
- Run the distributed test and capture the three PASS lines. It proves process-loss recovery against DynamoDB Local, not AWS regional availability.
- Terraform validation, reviewed plan and first AWS deployment passed. Recheck instance types, Spot capacity, EC2 quotas and cost for each new plan.
- Record actual AWS failure test, player reconnect time, acknowledged-state recovery, p95 action-ack latency, errors and cost per game; compare against an On-Demand baseline with the same workload.
- Do not claim zero downtime, 10k supported players, or certified production security without measured proof.
