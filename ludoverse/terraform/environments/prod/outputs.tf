output "alb_url" { value = "http://${module.alb.dns_name}" }
output "ecr_repository_url" { value = module.ecr.repository_url }
output "ecr_repository_name" { value = module.ecr.repository_name }
output "asg_name" { value = module.compute.asg_name }
output "log_group_name" { value = module.compute.log_group_name }
output "match_table" { value = module.dynamodb.table_name }
