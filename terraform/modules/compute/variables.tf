variable "name" { type = string }
variable "region" { type = string }
variable "vpc_id" { type = string }
variable "subnet_ids" { type = list(string) }
variable "app_port" { type = number }
variable "alb_security_group_id" { type = string }
variable "target_group_arn" { type = string }
variable "ecr_repository_url" { type = string }
variable "ecr_repository_arn" { type = string }
variable "image_tag" {
  type    = string
  default = "latest"
}
variable "dynamodb_table_name" { type = string }
variable "dynamodb_table_arn" { type = string }

variable "instance_types" {
  description = "Several types = several Spot capacity pools = fewer simultaneous interruptions."
  type        = list(string)
  default     = ["t3.small", "t3a.small", "t2.small", "t3.medium"]
}
variable "on_demand_base_capacity" {
  type    = number
  default = 1
}
variable "min_size" {
  type    = number
  default = 2
}
variable "desired_capacity" {
  type    = number
  default = 2
}
variable "max_size" {
  type    = number
  default = 4
}
variable "cpu_target" {
  type    = number
  default = 50
}
variable "log_retention_days" {
  type    = number
  default = 7
}

variable "room_table_name" { type = string }
variable "room_table_arn" { type = string }
variable "allowed_origin" { type = string }

variable "project" { type = string }
