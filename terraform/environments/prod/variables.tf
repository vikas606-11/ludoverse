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
  default = "initial"
  validation {
    condition     = var.image_tag != "latest" && can(regex("^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$", var.image_tag))
    error_message = "Use an immutable ECR release tag, not latest."
  }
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

variable "certificate_arn" {
  description = "Issued ACM certificate ARN in the deployment region. Required for public use."
  type        = string
  default     = ""
}
variable "domain_name" {
  description = "Hostname covered by the certificate, e.g. play.example.com."
  type        = string
  default     = ""
  validation {
    condition     = var.domain_name == "" || can(regex("^[a-zA-Z0-9.-]+$", var.domain_name))
    error_message = "Use a hostname, without protocol or path."
  }
}
variable "allowed_cidrs" {
  description = "IPv4 CIDRs allowed into the ALB; restrict HTTP demo to your own IP."
  type        = list(string)
  validation {
    condition     = length(var.allowed_cidrs) > 0 && alltrue([for c in var.allowed_cidrs : can(cidrnetmask(c))])
    error_message = "Supply at least one valid IPv4 CIDR."
  }
}
variable "allow_http_demo" {
  description = "Explicitly permit restricted, temporary plaintext testing only."
  type        = bool
  default     = false
}
