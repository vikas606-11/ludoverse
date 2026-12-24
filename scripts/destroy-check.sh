#!/usr/bin/env bash
# After `terraform destroy`: list anything that could still bill you. Empty sections = clean.
source "$(dirname "$0")/_common.sh"; need aws
R="--region $AWS_REGION"; P="${PROJECT:-ludoverse}"
echo "== EC2 instances (not terminated)"; aws ec2 describe-instances $R --filters "Name=tag:Project,Values=$P" "Name=instance-state-name,Values=pending,running,stopping,stopped" --query 'Reservations[].Instances[].[InstanceId,State.Name]' --output text
echo "== Auto Scaling groups"; aws autoscaling describe-auto-scaling-groups $R --query "AutoScalingGroups[?contains(AutoScalingGroupName,'$P')].AutoScalingGroupName" --output text
echo "== Load balancers"; aws elbv2 describe-load-balancers $R --query "LoadBalancers[?contains(LoadBalancerName,'$P')].LoadBalancerName" --output text
echo "== Target groups"; aws elbv2 describe-target-groups $R --query "TargetGroups[?contains(TargetGroupName,'$P')].TargetGroupName" --output text
echo "== ECR repositories"; aws ecr describe-repositories $R --query "repositories[?contains(repositoryName,'$P')].repositoryName" --output text 2>/dev/null
echo "== DynamoDB tables"; aws dynamodb list-tables $R --query "TableNames[?contains(@,'$P')]" --output text
echo "== CloudWatch log groups"; aws logs describe-log-groups $R --log-group-name-prefix "/$P" --query 'logGroups[].logGroupName' --output text
echo "== Elastic IPs"; aws ec2 describe-addresses $R --query 'Addresses[].[PublicIp,AssociationId]' --output text
echo "== VPCs tagged $P"; aws ec2 describe-vpcs $R --filters "Name=tag:Project,Values=$P" --query 'Vpcs[].VpcId' --output text
echo; echo "Also check Billing > Bills a day later to confirm charges stopped."
echo "The state bucket from bootstrap is NOT removed by destroy (cents/month). Remove it with: terraform -chdir=terraform/bootstrap destroy -var force_destroy_state_bucket=true"
