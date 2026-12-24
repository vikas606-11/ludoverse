locals { name = "${var.project}-prod" }

module "network" {
  source = "../../modules/network"
  name   = local.name
}

module "ecr" {
  source = "../../modules/ecr"
  name   = var.project
}

module "dynamodb" {
  source = "../../modules/dynamodb"
  name   = local.name
}

module "alb" {
  depends_on      = [terraform_data.configuration]
  source          = "../../modules/alb"
  name            = local.name
  vpc_id          = module.network.vpc_id
  subnet_ids      = module.network.public_subnet_ids
  app_port        = var.app_port
  certificate_arn = var.certificate_arn
  allowed_cidrs   = var.allowed_cidrs
  allow_http_demo = var.allow_http_demo
}

module "compute" {
  depends_on              = [terraform_data.configuration]
  source                  = "../../modules/compute"
  name                    = local.name
  region                  = var.region
  vpc_id                  = module.network.vpc_id
  subnet_ids              = module.network.public_subnet_ids
  app_port                = var.app_port
  alb_security_group_id   = module.alb.security_group_id
  target_group_arn        = module.alb.target_group_arn
  ecr_repository_url      = module.ecr.repository_url
  ecr_repository_arn      = module.ecr.repository_arn
  image_tag               = var.image_tag
  dynamodb_table_name     = module.dynamodb.table_name
  dynamodb_table_arn      = module.dynamodb.table_arn
  project                 = var.project
  room_table_name         = module.dynamodb.room_table_name
  room_table_arn          = module.dynamodb.room_table_arn
  allowed_origin          = var.certificate_arn == "" ? "" : "https://${var.domain_name}"
  instance_types          = var.instance_types
  on_demand_base_capacity = var.on_demand_base_capacity
  min_size                = var.min_size
  desired_capacity        = var.desired_capacity
  max_size                = var.max_size
  cpu_target              = var.cpu_target
}

# Cost guard for the one-week run.
resource "aws_budgets_budget" "monthly" {
  count        = var.budget_email == "" ? 0 : 1
  name         = "${local.name}-budget"
  budget_type  = "COST"
  limit_amount = tostring(var.budget_limit_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.budget_email]
  }
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.budget_email]
  }
}

resource "terraform_data" "configuration" {
  lifecycle {
    precondition {
      condition     = var.certificate_arn == "" || var.domain_name != ""
      error_message = "domain_name is required with certificate_arn."
    }
    precondition {
      condition     = var.min_size <= var.desired_capacity && var.desired_capacity <= var.max_size && var.on_demand_base_capacity <= var.desired_capacity
      error_message = "Invalid ASG capacity settings."
    }
  }
}
