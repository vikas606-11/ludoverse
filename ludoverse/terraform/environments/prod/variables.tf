variable "project" {
  type    = string
  default = "ludoverse"
}
variable "region" {
  type    = string
  default = "ap-south-1"
}
variable "app_port" {
  type    = number
  default = 3001
}
variable "image_tag" {
  type    = string
  default = "latest"
}
variable "instance_types" {
  type    = list(string)
  default = ["t3.small", "t3a.small", "t2.small", "t3.medium"]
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
variable "budget_email" {
  description = "Email for the $20 monthly budget alert. Leave empty to skip."
  type        = string
  default     = ""
}
variable "budget_limit_usd" {
  type    = number
  default = 20
}
