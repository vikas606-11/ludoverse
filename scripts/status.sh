#!/usr/bin/env bash
# Show the ASG's instances (Spot vs On-Demand) and the target group health.
source "$(dirname "$0")/_common.sh"; need aws
ASG="$(tfout asg_name)"
aws autoscaling describe-auto-scaling-groups --auto-scaling-group-names "$ASG" --region "$AWS_REGION" \
  --query 'AutoScalingGroups[0].Instances[].[InstanceId,AvailabilityZone,LifecycleState,HealthStatus]' --output table
IDS=$(aws autoscaling describe-auto-scaling-groups --auto-scaling-group-names "$ASG" --region "$AWS_REGION" \
  --query 'AutoScalingGroups[0].Instances[].InstanceId' --output text)
[ -n "$IDS" ] && aws ec2 describe-instances --instance-ids $IDS --region "$AWS_REGION" \
  --query 'Reservations[].Instances[].[InstanceId,InstanceType,InstanceLifecycle||`on-demand`,PublicIpAddress]' --output table
aws elbv2 describe-target-health --target-group-arn "$(tfout target_group_arn)" --region "$AWS_REGION" --query 'TargetHealthDescriptions[].[Target.Id,TargetHealth.State,TargetHealth.Reason]' --output table
echo "App: $(tfout alb_url)/health"; curl -s -m 5 "$(tfout alb_url)/health" || true; echo
