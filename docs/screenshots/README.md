# LudoVerse — Deployment evidence

A dated portfolio evidence gallery for the initial AWS deployment on **25 December 2026**. The [validation report](../VALIDATION.md) separates observed AWS checks, operator-confirmed gameplay, and local tests. Screenshots are genuine captures, not generated mockups.

## GitHub Actions — successful release

The release workflow built and tested the application and published the immutable ECR image after correcting the OIDC trust configuration.

[Open the successful publish run](https://github.com/vikas606-11/ludoverse/actions/runs/51631507444).

![Successful GitHub Actions image publish workflow](03-github-actions.jpg)

## GitHub Actions — application and Terraform CI

Both application and Terraform jobs completed successfully on the documentation update. Deprecated-action warnings are visible; these are warnings, not failed jobs.

[Open the successful CI run](https://github.com/vikas606-11/ludoverse/actions/runs/51749286732).

![Successful application and Terraform CI jobs](03b-ci-validation.jpg)

## AWS EC2 — running fleet

Operator screenshot from 25 December 2026, sanitized before publication. Two `t3.small` instances are running across ap-south-1a and ap-south-1b; both show 3/3 status checks passed. Instance IDs and public hostnames have been removed.

![Two running t3.small instances with passing status checks in separate Availability Zones](06-ec2-instances.webp)

## AWS EC2 — fulfilled Spot request

Operator screenshot from 25 December 2026, sanitized before publication. The one-time `t3.small` Spot request is active and fulfilled. This confirms Spot capacity was allocated; it does not demonstrate an interruption or a successful failover.

![Active fulfilled t3.small Spot request](07-spot-request.webp)

## Independent local validation — 25 December 2026

The production build and local HTTP/WebSocket workload were tested again: 48 automated tests passed, all five HTTP probes returned 200, and five simulated room workloads completed with 100 accepted actions and no failed workloads.

[Read the recorded local smoke and workload results](../VALIDATION.md#4-independent-local-retest-25-december).

This is measured local evidence, using memory storage, not an AWS load test or visual browser gameplay screenshot.

## Remaining screenshot checklist

| Suggested filename | Capture | Status |
| --- | --- | --- |
| `01-game-home.webp` | Hosted landing screen | Operator gameplay confirmed; new visual capture pending |
| `02-gameplay.webp` | Active hosted game with test guests | Visual capture pending |
| `03-github-actions.jpg` | Successful image publishing workflow | Included |
| `03b-ci-validation.jpg` | Both application and Terraform CI jobs green | Included |
| `04-ecr.webp` | Repository image tag and pushed status | AWS verified earlier; console screenshot pending |
| `05-terraform-plan.webp` | Review summary: 24 add, 0 change, 0 destroy (not raw plan) | Deployment verified earlier; screenshot pending |
| `06-ec2-instances.webp` | Running fleet and status checks | Included; sanitized operator capture |
| `07-spot-request.webp` | Active fulfilled Spot request | Included; sanitized operator capture |
| `08-autoscaling.webp` | ASG min 2, desired 2, max 3, instances InService | AWS verified earlier; screenshot pending |
| `09-alb-target-health.webp` | Two healthy targets, health check path /health | AWS verified earlier; screenshot pending |
| `10-dynamodb.webp` | Two tables ACTIVE | AWS verified earlier; screenshot pending |
| `11-cloudwatch.webp` | Application startup and dependency-ready metrics | AWS verified earlier; screenshot pending |
| `12-spot-recovery.webp` | Controlled interruption/reconnect and replacement | Pending measured experiment |
| `13-load-test.webp` | Actual cloud workload, actions, p50/p95, errors | Pending measured experiment |

The independent browser could not reach the hosted URL from this environment; the deployment has an operator-approved IPv4 allowlist. The local browser runtime was also missing its executable. AWS access required reauthentication during this evidence capture. No network permissions were changed, and no fabricated console or gameplay screenshots are included.

## Sanitize and add future screenshots

- Crop or permanently redact account numbers, usernames/emails, full ARNs, instance IDs, request IDs, public/private IP addresses, DNS hostnames, bucket names containing account IDs, and billing/payment information.
- Remove credentials, access tokens, authorization URLs, secret values, room codes and real player names. Never upload a raw Terraform plan or state.
- Use test-only guest names for gameplay. Keep relevant result columns such as instance type, purchase option, state, AZ, health, ASG settings, test results and dates.
- Inspect final exported images and metadata before committing. An editable overlay is not a permanent redaction.
- Commit the sanitized files to `docs/screenshots/`, add a relative Markdown image reference under a descriptive caption, and open a pull request. Never add broken image links or present expected results as measured experiments.

