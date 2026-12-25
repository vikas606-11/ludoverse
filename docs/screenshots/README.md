# Deployment screenshots and portfolio evidence

The initial AWS deployment and operator gameplay were validated on 25 December 2026. This folder is reserved for **sanitized** evidence. No screenshots are included yet; add files here after reviewing them for sensitive information. The [validation report](../VALIDATION.md) records the verified facts regardless of screenshot availability.

## Capture checklist

| Suggested filename | What to capture | Evidence status |
| --- | --- | --- |
| `01-game-home.webp` | Hosted LudoVerse landing screen | Capture/add |
| `02-gameplay.webp` | Active game with test guest names and visible board | Capture/add |
| `03-github-actions.webp` | Successful publish job with 48 passing tests and immutable tag | Workflow verified; capture/add |
| `04-ecr.webp` | Repository image tag and pushed status | Verified; capture/add |
| `05-terraform-plan.webp` | Summary: 24 add, 0 change, 0 destroy (not the raw plan) | Verified; capture/add |
| `06-ec2-instances.webp` | Both running t3.small instances, availability zones and 3/3 status checks | Operator screenshot captured; sanitize/add |
| `07-spot-request.webp` | Active/fulfilled Spot request for one instance, t3.small | Operator screenshot captured; sanitize/add |
| `08-autoscaling.webp` | ASG min 2, desired 2, max 3, both instances InService | Verified; capture/add |
| `09-alb-target-health.webp` | Two healthy targets, health check path /health | Verified; capture/add |
| `10-dynamodb.webp` | Two tables ACTIVE | Verified; capture/add |
| `11-cloudwatch.webp` | Application startup and dependency-ready metrics | Verified; capture/add |
| `12-spot-recovery.webp` | Actual controlled interruption/reconnect and target replacement | Pending experiment |
| `13-load-test.webp` | Actual cloud workload, completed actions, p50/p95, errors | Pending experiment |

## Sanitize before committing

- Crop or permanently redact account numbers, usernames/emails, full ARNs, instance IDs, request IDs, public/private IP addresses, DNS hostnames, bucket names containing account IDs, and billing/payment information.
- Remove credentials, access tokens, authorization URLs, secret values, room codes and real player names. Never upload a raw Terraform plan or state.
- For a game screenshot use test-only guest names, with no account details visible.
- Retain the relevant result columns: instance type, purchase option, state, AZ, health check, ASG settings, test results and dates.
- Inspect the exported image (including metadata if applicable) before adding it to Git. A visual overlay that remains editable is not a permanent redaction.

## Add each screenshot

Use the filenames above (or update the link accordingly). From the repository root:

```bash
git switch -c docs/deployment-screenshots
# Copy reviewed, sanitized images into docs/screenshots.
git add docs/screenshots
git commit -m "docs: add sanitized deployment evidence"
git push -u origin docs/deployment-screenshots
```

Open a pull request. In this README, insert a relative Markdown image reference below the appropriate caption once the file exists, for example:

```markdown
### EC2 fleet — 25 December 2026
![Two healthy t3.small instances in different Availability Zones](06-ec2-instances.webp)
```

Do not add broken image links for screenshots that have not been committed. Add actual dates and distinguish local integration results from live AWS failure tests. Evidence should make the engineering claims reproducible without exposing private infrastructure identifiers.
