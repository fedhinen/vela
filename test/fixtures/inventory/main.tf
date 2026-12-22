# Mini account: the same one in every format of this folder.
resource "aws_vpc" "main" {
  cidr_block = "10.0.0.0/16"
  tags = {
    Name = "shop-vpc"
  }
}

resource "aws_subnet" "pub" {
  vpc_id     = aws_vpc.main.id
  cidr_block = "10.0.0.0/24"
  tags = { Name = "public-a" }
}

resource "aws_subnet" "app" {
  vpc_id     = aws_vpc.main.id
  cidr_block = "10.0.1.0/24"
  tags = { Name = "app-a" } // trailing comment
}

resource "aws_internet_gateway" "igw" {
  vpc_id = aws_vpc.main.id
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.igw.id
  }
}

resource "aws_route_table_association" "pub" {
  subnet_id      = aws_subnet.pub.id
  route_table_id = aws_route_table.public.id
}

resource "aws_instance" "web" {
  ami           = "ami-123"
  instance_type = "t3.small"
  subnet_id     = aws_subnet.app.id
  user_data     = <<-EOT
    #!/bin/bash
    echo "} not a brace ${var.x}"
  EOT
  tags = { Name = "web-1" }
}

resource "aws_lambda_function" "orders" {
  function_name = "orders"
  runtime       = "nodejs20.x"
  /* block comment { */
  vpc_config {
    subnet_ids         = [aws_subnet.app.id]
    security_group_ids = []
  }
}

resource "aws_sqs_queue" "jobs" {
  name = "jobs"
}

resource "aws_lambda_event_source_mapping" "jobs" {
  event_source_arn = aws_sqs_queue.jobs.arn
  function_name    = aws_lambda_function.orders.arn
}

resource "aws_api_gateway_rest_api" "shop" {
  name = "shop-api"
}

resource "aws_lambda_permission" "api" {
  function_name = aws_lambda_function.orders.function_name
  source_arn    = "${aws_api_gateway_rest_api.shop.execution_arn}/*/POST/orders"
}

resource "aws_wafv2_web_acl" "edge" {
  name  = "edge-acl"
  scope = "REGIONAL"
}

resource "aws_lb" "front" {
  name    = "front"
  subnets = [aws_subnet.pub.id]
}

resource "aws_lb_target_group" "web" {
  name = "web-tg"
}

resource "aws_lb_listener" "https" {
  load_balancer_arn = aws_lb.front.arn
  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.web.arn
  }
}

resource "aws_lb_target_group_attachment" "web" {
  target_group_arn = aws_lb_target_group.web.arn
  target_id        = aws_instance.web.id
}

resource "aws_wafv2_web_acl_association" "front" {
  web_acl_arn  = aws_wafv2_web_acl.edge.arn
  resource_arn = aws_lb.front.arn
}

resource "aws_iam_role" "a" {}
resource "aws_iam_role" "b" {}

data "aws_region" "current" {}
