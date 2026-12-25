# LudoVerse 2.0 — Complete AWS Spot Instance + Terraform Deployment Guide

**Audience:** Windows / PowerShell, beginner-friendly, with optional Git Bash automation.  
**Goal:** deploy a recoverable multiplayer gaming demo using 1 On-Demand baseline instance + Spot capacity, not a single fragile Spot host.  
**Status:** initial AWS demo deployed and verified on 25 December 2026. See [VALIDATION.md](VALIDATION.md) for the recorded evidence. Every AWS apply can create chargeable resources; review your own configuration and cost before applying.

## Quick path — GitHub Actions + Terraform, no local Docker

This is the path used for the first hosted deployment. GitHub Actions builds and publishes the Docker image on its runner; EC2 pulls it at launch. Docker Desktop is **not required** on your Windows computer.

1. Clone/pull the repository on `main` and authenticate to AWS as an authorized non-root user/role (section 2).
2. Bootstrap the encrypted S3 remote state and exact-repository GitHub OIDC publisher (section 6). If already created, preserve its original local Terraform state; do not recreate it.
3. Initialize the production backend, set the real operator public IPv4 /32 and ASG settings (section 7), and create ECR only on the first deployment (section 8).
4. GitHub → Actions → **Publish release image** → Run workflow on `main`. Use the configured production environment, review the passing tests and copy the immutable release tag (section 9).
5. Persist the tag in `terraform/environments/prod/release.auto.tfvars`. Review a full plan and apply it (section 10).
6. Get the URL from Terraform output, verify target health, Spot/On-Demand purchase options and app readiness (section 11). HTTP access remains restricted to your approved IP.

For an already-running stack, do not repeat bootstrap or ECR creation. A doc-only commit does not deploy a new app image; the release publisher must be dispatched explicitly. The initial validated image was `16ca934544b2-51631507444-3` (historical release, not a permanent default).

## 1. Understand the architecture

```
Browser -> Application Load Balancer -> EC2 Auto Scaling Group (2 AZs)
                                         | One On-Demand baseline
                                         | Spot above baseline
                                         | Container from Amazon ECR
                                         v
                                DynamoDB active rooms / match table
                                CloudWatch Logs / IAM instance role

Terraform bootstrap -> S3 versioned encrypted state bucket
Terraform prod -> VPC, public subnets, IGW, ALB, SGs, ECR, DynamoDB, EC2 ASG, logs, budget
```

Spot is discounted spare compute capacity that can be interrupted. The On-Demand base gives you baseline capacity; capacity rebalancing and multiple instance types help replacement. Neither guarantees no downtime. The application persists active game actions in DynamoDB, so a different server can resume committed state. See `ARCHITECTURE.md`.

## 2. Install and verify prerequisites

Install from official sources:
- Node.js 24 LTS: https://nodejs.org/en/download
- Git for Windows: https://git-scm.com/download/win
- Docker Desktop (optional, only for local Docker/Compose tests or local image publishing; GitHub Actions alternative in section 9): https://docs.docker.com/desktop/setup/install/windows-install/
- AWS CLI v2: https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html
- Terraform 1.10.5 or compatible newer 1.x: https://developer.hashicorp.com/terraform/install
  (the stacks lock the AWS provider at v5.100.0; don't blindly upgrade provider versions).

Open a **new PowerShell window** after installation:
```powershell
node --version
npm --version
aws --version
terraform version
git --version
```

Clone the repository (or pull main in your existing working copy), then enter the directory containing package.json. Example:
```powershell
git clone https://github.com/vikas606-11/ludoverse.git
cd ludoverse
Get-ChildItem
```

Ensure you have an AWS sandbox account or authorized role, MFA and billing access. Never use root credentials or put AWS keys into source code/chat. Prefer AWS IAM Identity Center (SSO):
```powershell
aws configure sso
aws sso login --profile ludoverse
$env:AWS_PROFILE = "ludoverse"
$env:AWS_REGION = "ap-south-1"
aws sts get-caller-identity
```
If using AWS CLI browser login with an authorized non-root IAM user instead of SSO, the following Windows CMD flow was used for the first deployment. The credential-process profile lets Terraform's AWS SDK use the CLI's short-lived login credentials without copying or creating long-lived keys.

```cmd
aws configure set region ap-south-1 --profile ludoverse-admin
aws login --profile ludoverse-admin
aws configure set credential_process "aws configure export-credentials --profile ludoverse-admin --format process" --profile ludoverse-terraform
aws configure set region ap-south-1 --profile ludoverse-terraform
set AWS_PROFILE=ludoverse-terraform
set AWS_REGION=ap-south-1
aws sts get-caller-identity --query Arn --output text
```

For PowerShell use `$env:AWS_PROFILE = "ludoverse-terraform"` and `$env:AWS_REGION = "ap-south-1"` instead of `set`. Refresh the IAM login when expired. Use your organization's approved AWS authentication if neither option is available. Do not run the credential export command directly to print secrets into the terminal or share its output. The provisioning role must be permitted to manage S3 state, VPC, ALB, EC2, Auto Scaling (including service-linked roles), IAM roles/pass-role, ECR, DynamoDB, CloudWatch, and Budgets. It is intentionally separate from the ECR-only GitHub publisher. Do not grant permanent AdministratorAccess to GitHub.

**Verify the account ID and region before every apply/destroy.** If your credentials are expired or you're in the wrong account, stop.

## 3. Cost guard BEFORE deployment

Open AWS Billing -> Budgets and create an actual/forecast cost alert, independently of Terraform. Confirm the email subscription if requested. Pick your own maximum spend; an alert is not a hard limit. Review the AWS Pricing Calculator (https://calculator.aws/) for Mumbai (ap-south-1).

Cost components: On-Demand EC2 + Spot EC2 hours, Application Load Balancer and capacity-unit usage, public IPv4 addresses (instances and internet-facing ALB), EBS root volumes, ECR storage, DynamoDB requests/storage, CloudWatch ingestion/storage, data transfer and any DNS/domain charges. Capacity rebalancing or rolling deployments can briefly launch extra instances. AWS credits/free tier are account-dependent.

The old README's $10–15 for seven days was an estimate, not a current quote. Calculate your own budget; do not assume this is free. Example cost calculation for an illustrative deployment, **not AWS prices**: if your On-Demand is $0.03/h and your Spot is $0.012/h, 168 hours of one each cost $7.056 in EC2 charges, *excluding* all other components. A real estimate must include every listed component and taxes.

DynamoDB polling cost scale: ten active rooms present on two hosts at one read per second = 20 reads/s = 72,000 room reads/hour before size rounding, heartbeats, actions and history queries. A strongly consistent 12 KiB item consumes three read request units per read. Do not extrapolate cheap demo cost to thousands of rooms. Restrict access, start with small tests, destroy promptly.

## 4. Validate locally first

```powershell
npm ci
npm run typecheck
npm test
npm run build
npm audit
```

Start the app in development (both processes):
```powershell
npm run dev
```
Open http://localhost:5173. Play local multiplayer, vs computer, and online within one server. Stop it with Ctrl+C before container tests.

Optional DynamoDB Local (no paid cloud; requires Docker locally, or use the GitHub CI job which runs the same integration tests):
```powershell
docker compose up -d ddb
docker compose ps
npm run test:distributed
```
If the first call reports connection refused, wait for the database to start; rerun once. Expected test output:
```
PASS cross-server room creation, start, action, authorization and stale-action rejection
PASS abrupt server loss: reconnect on surviving server with exact committed state
PASS winning room state and match history committed together
```
This is a process-loss test against a real local DynamoDB emulator, not a live AWS availability claim.

Manual two-container demo:
```powershell
npm run db:local
docker compose --profile demo up -d --build app-a app-b
```
Open http://localhost:3001 and http://localhost:3002, use separate tabs, create on A and join on B. Start and play. `docker compose stop app-a` proves B remains available; restart A and return to original tab. For rejoining the same seat on B after A dies, use the automated test (it explicitly transfers the seat token); the two browser ports have separate storage. In AWS the ALB provides one common origin and reconnect routes happen automatically.

Clean up local containers:
```powershell
docker compose --profile demo down -v
```

## 5. Terraform basics

Two roots exist and must be initialized separately:
- `terraform/bootstrap`: state bucket and optional publishing role; local state by design.
- `terraform/environments/prod`: main infrastructure; remote S3 state with native lock file.

`terraform init` installs the provider and configures the backend. `terraform validate` checks schemas without planning live resources. `terraform plan` previews changes; `terraform apply` changes paid resources. `terraform destroy` deletes managed resources. Keep the state safe; deleting a state file doesn't delete infrastructure. S3 versioning assists recovery and S3 lockfile prevents concurrent state changes.

Run syntax and schema checks:
```powershell
terraform fmt -check -recursive terraform
terraform -chdir=terraform/bootstrap init -backend=false
terraform -chdir=terraform/bootstrap validate
terraform -chdir=terraform/environments/prod init -backend=false
terraform -chdir=terraform/environments/prod validate
```
Schema validation passed in the repository CI before the hosted deployment. Re-run it on your own PC/CI before applying. If you used `init -backend=false` for validation, reinitialize the S3 backend in section 7 before planning.

## 6. Bootstrap remote state

OIDC is off by default. For the recommended GitHub publishing path, set `github_repo` in the private `terraform/bootstrap/terraform.tfvars` **before planning/applying the bootstrap**, and retain that file with the original local state. The trust policy appends `:environment:production` to `repo:${var.github_repo}`.

GitHub's default subject can contain immutable owner/repository IDs. For repositories using that format, use `github_repo = "OWNER@OWNER_ID/REPO@REPO_ID"`; repositories retaining the legacy subject may use `"OWNER/REPO"`. The value must match the exact issued subject, including the environment. For this repository's initial deployment the immutable subject was required. Verify the public owner and repository IDs through GitHub's repository metadata, never print an OIDC token. Do not wildcard the subject or expand the publisher's permissions to fix an authentication error. See [GitHub OIDC reference](https://docs.github.com/en/actions/reference/security/oidc#immutable-subject-claims).

If an OIDC trust policy was corrected directly during troubleshooting (as it was in the first LudoVerse deployment), reconcile the original private bootstrap variables and inspect `terraform -chdir=terraform/bootstrap plan` before any future apply; otherwise Terraform could restore the old trust condition. Use `create_oidc_provider = false` if an existing provider is shared by the account rather than owned by this bootstrap. Do not change this flag for an already-managed provider merely to reconcile the subject.

```powershell
terraform -chdir=terraform/bootstrap init
terraform -chdir=terraform/bootstrap plan -var="region=ap-south-1" -out=bootstrap.tfplan
terraform -chdir=terraform/bootstrap show bootstrap.tfplan
terraform -chdir=terraform/bootstrap apply bootstrap.tfplan
$StateBucket = terraform -chdir=terraform/bootstrap output -raw state_bucket
$StateBucket
```

Review before apply: the bucket is encrypted, versioned, blocks public access and denies plaintext S3 requests. Keep the bootstrap local tfstate securely backed up and never commit it. If the bootstrap already exists, use its original state — don't create a new bucket with the same name. Delete the bootstrap plan file afterwards:
```powershell
Remove-Item terraform/bootstrap/bootstrap.tfplan
```

## 7. Configure main stack

```powershell
if (!(Test-Path terraform/environments/prod/terraform.tfvars)) {
  Copy-Item terraform/environments/prod/terraform.tfvars.example terraform/environments/prod/terraform.tfvars
}
notepad terraform/environments/prod/terraform.tfvars
```

Edit these values:
```hcl
region = "ap-south-1"
budget_email = "YOUR_REAL_EMAIL"
budget_limit_usd = 20
# Use your real public IPv4 /32; add a friend's /32 only if needed.
allowed_cidrs = ["YOUR_PUBLIC_IPV4/32"]
allow_http_demo = true
min_size = 2
desired_capacity = 2
max_size = 3
on_demand_base_capacity = 1
```

Use a valid IPv4 string, not the placeholder or example address 203.0.113.10. You can find your public IPv4 through your ISP/router or a trusted IP-check service. A restricted HTTP demo uses plaintext: **use test-only names/data and do not send credentials or sensitive information**. For any broad public deployment configure HTTPS first (step 12); HTTP demo only allows /32s in Terraform.

`desired_capacity=2` and `on_demand_base_capacity=1` means baseline one On-Demand and additional Spot capacity. Four x86 instance types offer several capacity pools. Capacity is not promised. The first deployment used `max_size=3` to fit its 5-vCPU Spot quota in Mumbai (two 2-vCPU Spot instances above the base at ordinary maximum capacity). Recheck your quotas before choosing a larger maximum. Max size limits normal scaling, not transient replacement capacity. Target tracking is CPU-based; it is only an initial policy. ASG desired capacity changes due to scaling are intentionally ignored by Terraform after creation. To change desired capacity deliberately, use AWS Auto Scaling within the min/max bounds.

Initialize remote backend:
```powershell
terraform -chdir=terraform/environments/prod init -reconfigure "-backend-config=bucket=$StateBucket" "-backend-config=region=ap-south-1"
terraform -chdir=terraform/environments/prod validate
```

## 8. Create ECR only (first-time dependency)

The image must exist before EC2 launches. A targeted plan is an intentional one-time bootstrap exception, not a regular deployment practice.

```powershell
terraform -chdir=terraform/environments/prod plan -target=module.ecr -out=ecr.tfplan
terraform -chdir=terraform/environments/prod show ecr.tfplan
terraform -chdir=terraform/environments/prod apply ecr.tfplan
```

Check ECR in the AWS console. Terraform creates an immutable repository (default name ludoverse). It also enables scan-on-push; review scanning results. ECR retains tagged release images for rollback; remove obsolete tags deliberately after verifying none are in use.

## 9. Build, smoke-test and publish an immutable image

### A. Recommended: GitHub Actions (no local Docker)

- Configure GitHub environment `production`, restrict deployment to `main`, and use required reviewers where supported. Add `AWS_DEPLOY_ROLE_ARN` as a repository/environment Actions secret from the bootstrap `github_role_arn` output. Set `AWS_REGION` and `ECR_REPOSITORY` Actions variables if non-default.
- On GitHub, open Actions → **Publish release image** → Run workflow on `main`. It checks dependencies/typecheck/tests, builds the frontend, audits dependencies, builds the linux/amd64 container, tests /health, assumes the scoped role with OIDC, then pushes the immutable tag to ECR.
- Wait for the workflow to pass. Copy the **Release tag** from its job summary, then persist it locally:

```powershell
$Tag = "REPLACE_WITH_SUCCESSFUL_RELEASE_TAG"
aws ecr describe-images --repository-name ludoverse --image-ids imageTag=$Tag --region ap-south-1
Set-Content -Encoding ascii terraform/environments/prod/release.auto.tfvars ('image_tag = "' + $Tag + '"')
```

For this first deployment, the [successful release run](https://github.com/vikas606-11/ludoverse/actions/runs/51631507444) published `16ca934544b2-51631507444-3`. Never use `latest` or an unverified tag. If the OIDC step fails with `sts:AssumeRoleWithWebIdentity`, inspect the exact trust subject and production environment as explained in section 6; do not grant administrator access.

### B. Alternative: local Docker (only if installed)

```powershell
$Repo = aws ecr describe-repositories --repository-names ludoverse --region ap-south-1 --query "repositories[0].repositoryUri" --output text
$Registry = ($Repo -split "/")[0]
$Tag = "v2-" + (Get-Date -Format "yyyyMMddHHmmss")
$Image = "${Repo}:${Tag}"
docker build --platform linux/amd64 -t $Image .
docker run -d --name ludoverse-smoke -p 127.0.0.1:3001:3001 $Image
Start-Sleep -Seconds 5
Invoke-RestMethod http://localhost:3001/health
docker logs ludoverse-smoke
docker rm -f ludoverse-smoke
```
If the health call fails, inspect logs, don't push/deploy that image. The local host must be free on port 3001. Docker build itself does not prove runtime startup.

```powershell
aws ecr get-login-password --region ap-south-1 | docker login --username AWS --password-stdin $Registry
docker push $Image
aws ecr describe-images --repository-name ludoverse --image-ids imageTag=$Tag --region ap-south-1
Set-Content -Encoding ascii terraform/environments/prod/release.auto.tfvars ('image_tag = "' + $Tag + '"')
```
Do not push or use `latest`: image tags are immutable. New tag for every build. If the tag already exists, reuse the verified existing image or choose another tag. Keep a record of the last known-good tag.

## 10. Provision the full stack

```powershell
terraform -chdir=terraform/environments/prod plan -out=release.tfplan
terraform -chdir=terraform/environments/prod show release.tfplan
```

STOP and review: region, bucket, ASG min/desired/max, 1 On-Demand baseline, multi-AZ public subnets, security groups, source CIDRs, launched AMI, image tag, two DynamoDB tables, log retention, budget, any replacements/destructions. Verify cost estimate. Apply only if correct:
```powershell
terraform -chdir=terraform/environments/prod apply release.tfplan
terraform -chdir=terraform/environments/prod output
Remove-Item terraform/environments/prod/release.tfplan
Remove-Item terraform/environments/prod/ecr.tfplan
```

Terraform's ASG configuration intentionally doesn't wait for all instances to be healthy. It may say apply complete before the application is ready. Allow several minutes for cloud-init, ECR pull and health checks.

## 11. Verify and troubleshoot

The initial hosted demo passed both EC2 status checks and the ALB's two target health checks, and internal HTTP tests on both instances. See [VALIDATION.md](VALIDATION.md) for the dated results. The following commands verify your current deployment, not just the historical snapshot.

```powershell
$ASG = terraform -chdir=terraform/environments/prod output -raw asg_name
$TG = terraform -chdir=terraform/environments/prod output -raw target_group_arn
$URL = terraform -chdir=terraform/environments/prod output -raw alb_url
$LogGroup = terraform -chdir=terraform/environments/prod output -raw log_group_name
aws autoscaling describe-auto-scaling-groups --auto-scaling-group-names $ASG --region ap-south-1
aws elbv2 describe-target-health --target-group-arn $TG --region ap-south-1
aws autoscaling describe-scaling-activities --auto-scaling-group-name $ASG --region ap-south-1 --max-items 10
Invoke-RestMethod "$URL/health"
Invoke-RestMethod "$URL/ready"
Invoke-RestMethod "$URL/api/matches"
aws logs tail $LogGroup --since 10m --region ap-south-1
Start-Process $URL
```

For Windows CMD, get the URL using `terraform -chdir=terraform/environments/prod output -raw alb_url` and open it from the approved network. Verify purchase options and instance types:

```cmd
aws ec2 describe-instances --filters "Name=tag:Name,Values=ludoverse-prod" "Name=instance-state-name,Values=running" --query "Reservations[].Instances[].[InstanceId,InstanceType,InstanceLifecycle,Placement.AvailabilityZone,State.Name]" --output table --region ap-south-1
```

An empty/None InstanceLifecycle indicates a regular On-Demand instance here; `spot` indicates Spot. The Spot Requests screen shows the request for that same Spot instance, not an extra EC2 server. Both healthy targets serve traffic simultaneously.

Console: EC2 -> Auto Scaling Groups -> Instance management and Activity. Check EC2 Instance lifecycle (Spot or normal). ALB -> Target groups -> Targets: verify two healthy targets when capacity permits. CloudWatch -> Log groups -> /ludoverse-prod/app. DynamoDB -> Tables -> ludoverse-prod-rooms and ludoverse-prod-matches.

| Symptom | First checks |
| --- | --- |
| ALB 503 | Targets not healthy; ASG activity, app logs, EC2 cloud-init |
| timeout from browser | Your current public IP /32 is in allowed_cidrs; ALB listener, target SG, URL |
| EC2 never launches | EC2 vCPU quotas, Spot capacity pools, IAM service-linked role, AMI compatibility |
| image pull fails | Image tag exists, linux/amd64 build, ECR instance role, egress, user-data log |
| health up but ready false | DynamoDB tables, instance role Get/Put/Describe permissions, AWS network |
| Socket fails | Use app URL not EC2 port; same-origin WebSocket; HTTPS cert domain matches |
| Room unavailable after restart | Both table names configured and shared; app health indicates dynamodb; check sync errors |
| app starts but old tag | ASG refresh status, instance template version, exact ECR tag |
| provider validation fails | Terraform version, AWS provider lock, plugins, HCL errors; don't apply before fixing |

If authorized, use AWS Systems Manager Session Manager (no SSH port) for instance troubleshooting; check `sudo tail -n 100 /var/log/user-data.log` and `sudo docker ps -a`. The AWS logs driver may not need local logs for normal app output; CloudWatch is the primary destination.

## 12. HTTPS before public access

For a domain you own (e.g. play.example.com):

1. AWS Certificate Manager in the same region as the ALB (ap-south-1). Request a public certificate for your chosen hostname.
2. Add ACM's DNS validation record at your DNS provider; wait until Issued.
3. Edit `terraform.tfvars`:
```hcl
allow_http_demo = false
certificate_arn = "REPLACE_WITH_ISSUED_ACM_ARN"
domain_name = "play.example.com"
allowed_cidrs = ["YOUR_PUBLIC_IPV4/32"]
```
4. Plan and apply. Terraform adds HTTPS/WSS listener and HTTP redirect, and configures the app origin. Use actual hostname, no path.
5. Get ALB DNS:
```powershell
terraform -chdir=terraform/environments/prod output -raw alb_dns_name
```
6. Create a CNAME for your subdomain pointing at ALB DNS (Route 53 Alias A if hosted zone). Do not point at a volatile EC2 IP. Keep DNS validation record for renewal.
7. Test HTTPS and online WebSocket reconnection from allowed IPs. Broaden CIDRs only after security review, abuse controls (WAF/reliable quotas), and cost monitoring. TLS alone does not make guest gaming production-secure.

External DNS and certificate resources are not automatically created/destroyed by Terraform in this code. The ALB terminates TLS; app targets are internal HTTP over the VPC.

## 13. Controlled fault tolerance demo

Use only your own disposable environment with test users. Open two unique browsers/tabs at the ALB URL, start an online match, record the displayed turn/moves, and confirm both targets healthy. If both clients happen to be connected to a surviving target, the test won't show reconnect; repeat carefully or use the local test to guarantee the killed connection.

PowerShell:
```powershell
$Ids = (aws autoscaling describe-auto-scaling-groups --auto-scaling-group-names $ASG --query "AutoScalingGroups[0].Instances[].InstanceId" --output text --region ap-south-1) -split "\s+"
aws ec2 describe-instances --instance-ids $Ids --query "Reservations[].Instances[].[InstanceId,InstanceLifecycle,State.Name]" --output table --region ap-south-1
```

Choose **only** the listed Spot instance in this exact ASG, confirm no real users and that one healthy target remains; execute EC2 termination intentionally from the EC2 console, or run the guarded script in Git Bash:
```bash
export AWS_REGION=ap-south-1
bash scripts/failure-test.sh
```
It asks for confirmation then terminates a Spot instance and checks health repeatedly. This simulates infrastructure loss, not the exact AWS two-minute interruption notice. Verify that the game resumes and previously acknowledged moves persist. Because disconnect AI or other players may take legitimate actions, check monotonic revision and committed history, not necessarily exact visual state after time has passed. Record reconnect time and ASG replacement events. Don't claim “zero downtime” if it reconnects with a pause.

## 14. Load test and monitoring

Start small. Script drives legal actions in actual Socket.IO rooms and reports action-ack p50/p95, completed workload count and failures (not completed matches). It is not a DDoS/stress generator. Only run on your own demo:
```powershell
npm run load:games -- http://localhost:3001 5 20
# Cloud, only after confirming cost and authorization:
$env:I_OWN_TARGET = "1"
npm run load:games -- $URL 5 20
Remove-Item Env:I_OWN_TARGET
```
Expect no guarantee of ASG scaling from this modest workload. Monitor ALB HealthyHostCount, TargetResponseTime for HTTP traffic, ActiveConnectionCount, ASG CPU, EC2 credits/memory logs, DynamoDB ConsumedReadCapacityUnits/ConsumedWriteCapacityUnits, throttles, errors and application action latency. Inspect /ready separately. Use CloudWatch Logs Insights in the app log group:
```
fields @timestamp, connections, localRooms, acceptedActions, rejectedActions, syncErrors, dependencyReady, rssBytes
| filter event = "metrics"
| sort @timestamp desc
| limit 100
```
For a stronger portfolio, define an availability/recovery SLO, run controlled experiments on several room counts and compare actual total cost, latency and failures for all-On-Demand vs mixed capacity. Do not extrapolate from local benchmarking to the AWS workload.

## 15. Updates and rollback

For an update, repeat build/smoke/push with a new immutable tag, keep the old tag, set `release.auto.tfvars`, then plan/apply normally. Terraform updates the launch-template version and requests rolling refresh. It maintains healthy capacity where resources/quotas permit, but no absolute uptime guarantee. Watch:
```powershell
aws autoscaling describe-instance-refreshes --auto-scaling-group-name $ASG --region ap-south-1
aws elbv2 describe-target-health --target-group-arn $TG --region ap-south-1
```
If a release fails, stop and inspect logs/refresh. Avoid competing refreshes. Cancel a failed/stuck refresh only after inspecting status:
```powershell
aws autoscaling cancel-instance-refresh --auto-scaling-group-name $ASG --region ap-south-1
```
Set release.auto.tfvars to the known-good immutable tag, plan and apply; monitor the new refresh and health. Rolling back can be unsafe for incompatible data schemas, so maintain backwards-compatible state or drain old games first. This is an operator-controlled rollback, not claimed automatic rollback.

Use the GitHub Actions publisher in section 9 for future releases, save the new immutable tag and review a fresh Terraform plan. No broad AWS permissions on untrusted PR workflows. Never commit .tfstate, .tfvars, keys or saved plan files.

## 16. Destroy resources after your demo

Save sanitized screenshots using [the evidence checklist](screenshots/README.md), measurements and any needed match records before destruction. This deletes game data and ECR images managed by the demo. Verify account/region and state:
```powershell
aws sts get-caller-identity
terraform -chdir=terraform/environments/prod state list
terraform -chdir=terraform/environments/prod plan -destroy -out=destroy.tfplan
terraform -chdir=terraform/environments/prod show destroy.tfplan
# ONLY when everything in this reviewed plan belongs to the disposable demo:
terraform -chdir=terraform/environments/prod apply destroy.tfplan
Remove-Item terraform/environments/prod/destroy.tfplan
terraform -chdir=terraform/environments/prod state list
```
Check EC2 (including stopped instances), EBS/volumes, EIPs, ASG, ALB, ECR, DynamoDB, CloudWatch, AWS Budgets, VPC. You may run `bash scripts/destroy-check.sh` in Git Bash. The bootstrap bucket, OIDC provider if created by bootstrap, and any independent DNS/certificate remain. Billing can lag.

**Preserve state until every dependent stack is destroyed.** To remove bootstrap only when no infrastructure in it or state bucket depends on it, inspect a bootstrap destroy plan. A versioned S3 bucket retains old state versions, so force-destroy explicitly removes them:
```powershell
terraform -chdir=terraform/bootstrap plan -destroy -var="force_destroy_state_bucket=true" -var="region=ap-south-1" -out=bootstrap-destroy.tfplan
terraform -chdir=terraform/bootstrap show bootstrap-destroy.tfplan
# Destructive: only apply after confirming bucket contains no state for anything else.
terraform -chdir=terraform/bootstrap apply bootstrap-destroy.tfplan
```
If you used github_repo or custom bootstrap vars, reproduce those exact provisioning settings for the review. Confirm Billing -> Bills and Cost Explorer again later. Budget alerts do not stop charges. Never manually delete state before resource cleanup.

## 17. Git Bash shortcuts

Once the local tests pass and terraform.tfvars is configured, these are optional shortcuts, not additional mandatory commands:
```bash
export AWS_REGION=ap-south-1
bash scripts/bootstrap.sh
bash scripts/deploy.sh
bash scripts/status.sh
# After your evidence is collected:
bash scripts/destroy.sh
```
The deploy script prompts before the main cost-bearing apply. It builds an immutable tag and smoke-tests the container. Destroy prompts and runs a leftover check. The step-by-step PowerShell method above is preferred for learning Terraform.

## Official references

- AWS Auto Scaling capacity rebalancing and Spot strategy: https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-capacity-rebalancing.html
- HashiCorp S3 backend and use_lockfile: https://developer.hashicorp.com/terraform/language/backend/s3
- Terraform ASG resource: https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/autoscaling_group
- ALB WebSockets and listener settings: https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-listeners.html
- ALB certificate guidance: https://docs.aws.amazon.com/elasticloadbalancing/latest/application/https-listener-certificates.html
- DynamoDB transaction IAM permissions: https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis-iam.html
- AWS Pricing Calculator: https://calculator.aws/

**Mentor rule:** The working AWS demo is a real milestone. The next experiments are live game recovery after Spot loss, measured cloud performance and cost, and safe teardown when the demo is no longer needed. Keep the distinction between deployment validation and production readiness.
