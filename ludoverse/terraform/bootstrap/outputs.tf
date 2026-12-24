output "state_bucket" { value = aws_s3_bucket.state.id }
output "region" { value = var.region }
output "github_role_arn" { value = local.ci ? aws_iam_role.github[0].arn : null }
