output "alb_url" { value = var.certificate_arn == "" ? "http://${module.alb.dns_name}" : "https://${var.domain_name}" }
output "ecr_repository_url" { value = module.ecr.repository_url }
output "ecr_repository_name" { value = module.ecr.repository_name }
output "asg_name" { value = module.compute.asg_name }
output "log_group_name" { value = module.compute.log_group_name }
output "match_table" { value = module.dynamodb.table_name }

output "alb_dns_name" { value = module.alb.dns_name }
output "room_table" { value = module.dynamodb.room_table_name }
output "target_group_arn" { value = module.alb.target_group_arn }
