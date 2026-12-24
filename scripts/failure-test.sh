#!/usr/bin/env bash
# Simulate a Spot reclaim: terminate one Spot instance, then watch /health every second.
# Screenshot the output + the ASG "Activity" tab for your documentation.
source "$(dirname "$0")/_common.sh"; need aws; need curl
ASG="$(tfout asg_name)"; URL="$(tfout alb_url)/health"
IDS=$(aws autoscaling describe-auto-scaling-groups --auto-scaling-group-names "$ASG" --region "$AWS_REGION" \
  --query 'AutoScalingGroups[0].Instances[].InstanceId' --output text)
[ -n "$IDS" ] || { echo "No ASG instances" >&2; exit 1; }
VICTIM=$(aws ec2 describe-instances --instance-ids $IDS --region "$AWS_REGION" \
  --query 'Reservations[].Instances[?InstanceLifecycle==`spot`].InstanceId' --output text | awk '{print $1}')
[ -n "$VICTIM" ] || { echo "No Spot instance in the ASG right now. Run ./scripts/status.sh." >&2; exit 1; }
echo "This terminates a real EC2 Spot instance from your demo ASG and may temporarily interrupt users or incur replacement costs."
read -r -p "Type terminate to proceed: " ans; [[ "$ans" == terminate ]] || exit 1
echo "$(date +%T) terminating Spot instance $VICTIM"
aws ec2 terminate-instances --instance-ids "$VICTIM" --region "$AWS_REGION" >/dev/null
ok=0; bad=0
for i in $(seq 1 180); do
  code=$(curl -s -o /dev/null -m 2 -w '%{http_code}' "$URL" || true)
  [ "$code" = "200" ] && ok=$((ok+1)) || bad=$((bad+1))
  printf '%s  /health -> %s   (ok=%d failed=%d)\n' "$(date +%T)" "${code:-000}" "$ok" "$bad"
  sleep 1
done
echo; aws autoscaling describe-scaling-activities --auto-scaling-group-name "$ASG" --region "$AWS_REGION" --max-items 6 \
  --query 'Activities[].[StartTime,StatusCode,Description]' --output table
