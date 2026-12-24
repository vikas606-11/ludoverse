variable "name" { type = string }

resource "aws_dynamodb_table" "matches" {
  name         = "${var.name}-matches"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "pk"
  range_key    = "sk"

  attribute {
    name = "pk"
    type = "S"
  }
  attribute {
    name = "sk"
    type = "S"
  }
  ttl {
    attribute_name = "expiresAt"
    enabled        = true
  }
  server_side_encryption { enabled = true }
}

output "table_name" { value = aws_dynamodb_table.matches.name }
output "table_arn" { value = aws_dynamodb_table.matches.arn }
