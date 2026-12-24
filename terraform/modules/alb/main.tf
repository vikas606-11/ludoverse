variable "name" { type = string }
variable "certificate_arn" { type = string }
variable "allowed_cidrs" { type = list(string) }
variable "allow_http_demo" { type = bool }

variable "vpc_id" { type = string }
variable "subnet_ids" { type = list(string) }
variable "app_port" { type = number }
variable "health_check_path" {
  type    = string
  default = "/health"
}
variable "deregistration_delay" {
  type    = number
  default = 30
}

resource "aws_security_group" "alb" {
  name        = "${var.name}-alb"
  description = "Public HTTP into the ALB"
  vpc_id      = var.vpc_id
  ingress {
    description = "HTTP"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = var.allowed_cidrs
  }
  dynamic "ingress" {
    for_each = var.certificate_arn == "" ? [] : [1]
    content {
      description = "HTTPS"
      from_port   = 443
      to_port     = 443
      protocol    = "tcp"
      cidr_blocks = var.allowed_cidrs
    }
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_lb" "this" {
  name                       = "${var.name}-alb"
  load_balancer_type         = "application"
  security_groups            = [aws_security_group.alb.id]
  subnets                    = var.subnet_ids
  idle_timeout               = 120 # long-lived Socket.IO connections
  drop_invalid_header_fields = true
  lifecycle {
    precondition {
      condition     = var.certificate_arn != "" || (var.allow_http_demo && !contains(var.allowed_cidrs, "0.0.0.0/0") && alltrue([for c in var.allowed_cidrs : endswith(c, "/32")]))
      error_message = "Configure ACM HTTPS or explicitly allow an HTTP demo restricted to individual IPv4 addresses (/32)."
    }
  }
}

resource "aws_lb_target_group" "app" {
  name                 = "${var.name}-tg"
  port                 = var.app_port
  protocol             = "HTTP"
  vpc_id               = var.vpc_id
  deregistration_delay = var.deregistration_delay

  health_check {
    path                = var.health_check_path
    matcher             = "200"
    interval            = 15
    timeout             = 5
    healthy_threshold   = 2
    unhealthy_threshold = 3
  }

  # WebSocket-only transport and external room state remove the need for sticky sessions.
}

resource "aws_lb_listener" "http" {
  load_balancer_arn = aws_lb.this.arn
  port              = 80
  protocol          = "HTTP"
  dynamic "default_action" {
    for_each = var.certificate_arn == "" ? [1] : []
    content {
      type             = "forward"
      target_group_arn = aws_lb_target_group.app.arn
    }
  }
  dynamic "default_action" {
    for_each = var.certificate_arn != "" ? [1] : []
    content {
      type = "redirect"
      redirect {
        port        = "443"
        protocol    = "HTTPS"
        status_code = "HTTP_301"
      }
    }
  }
}
resource "aws_lb_listener" "https" {
  count             = var.certificate_arn == "" ? 0 : 1
  load_balancer_arn = aws_lb.this.arn
  port              = 443
  protocol          = "HTTPS"
  certificate_arn   = var.certificate_arn
  ssl_policy        = "ELBSecurityPolicy-TLS13-1-2-2021-06"
  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.app.arn
  }
}

output "dns_name" { value = aws_lb.this.dns_name }
output "target_group_arn" { value = aws_lb_target_group.app.arn }
output "security_group_id" { value = aws_security_group.alb.id }
