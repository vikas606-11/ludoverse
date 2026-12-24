variable "project" {
  type    = string
  default = "ludoverse"
}
variable "region" {
  type    = string
  default = "ap-south-1"
}
variable "github_repo" {
  description = "owner/repo allowed to deploy via OIDC. Leave empty to skip CI/CD role."
  type        = string
  default     = ""
}
variable "create_oidc_provider" {
  description = "Set false if the account already has the GitHub OIDC provider."
  type        = bool
  default     = true
}
variable "github_role_policy_arn" {
  type    = string
  default = "arn:aws:iam::aws:policy/AdministratorAccess"
}
variable "force_destroy_state_bucket" {
  type    = bool
  default = false
}
