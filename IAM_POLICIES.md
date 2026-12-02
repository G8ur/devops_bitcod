# IAM Policies and Security Configurations

## Overview

This document details the IAM roles, policies, and security configurations implemented for the GraphQL serverless architecture on AWS.

## IAM Policy Structure

### 1. Lambda Execution Role

**Role Name**: `graphql-lambda-execution-role`

**Trust Policy**:
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Service": "lambda.amazonaws.com"
      },
      "Action": "sts:AssumeRole"
    }
  ]
}
```

**Managed Policies Attached**:
1. `AWSLambdaBasicExecutionRole` - CloudWatch Logs access
2. `AWSXRayDaemonWriteAccess` - X-Ray tracing

**Custom Inline Policy**: `LambdaRDSAccess`
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "RDSAccess",
      "Effect": "Allow",
      "Action": [
        "rds-db:connect",
        "rds-db:execute"
      ],
      "Resource": [
        "arn:aws:rds-db:${AWS::Region}:${AWS::AccountId}:dbuser:${DBInstanceIdentifier}/${DBUser}"
      ]
    },
    {
      "Sid": "SecretsManagerAccess",
      "Effect": "Allow",
      "Action": [
        "secretsmanager:GetSecretValue",
        "secretsmanager:DescribeSecret"
      ],
      "Resource": [
        "arn:aws:secretsmanager:${AWS::Region}:${AWS::AccountId}:secret:${SecretName}-*"
      ]
    },
    {
      "Sid": "SSMReadAccess",
      "Effect": "Allow",
      "Action": [
        "ssm:GetParameter",
        "ssm:GetParameters"
      ],
      "Resource": [
        "arn:aws:ssm:${AWS::Region}:${AWS::AccountId}:parameter/graphql-serverless/*"
      ]
    },
    {
      "Sid": "CloudWatchMetrics",
      "Effect": "Allow",
      "Action": [
        "cloudwatch:PutMetricData"
      ],
      "Resource": "*",
      "Condition": {
        "StringEquals": {
          "cloudwatch:namespace": "AWS/Lambda"
        }
      }
    }
  ]
}
```

---

### 2. ECS Task Execution Role

**Role Name**: `graphql-ecs-task-execution-role`

**Trust Policy**:
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Service": "ecs-tasks.amazonaws.com"
      },
      "Action": "sts:AssumeRole"
    }
  ]
}
```

**Managed Policies Attached**:
1. `AmazonECSTaskExecutionRolePolicy` - ECS task execution
2. `CloudWatchLogsFullAccess` - CloudWatch Logs

**Custom Inline Policy**: `ECSRDSLambdaAccess`
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "RDSDataAPIAccess",
      "Effect": "Allow",
      "Action": [
        "rds-data:ExecuteStatement",
        "rds-data:BatchExecuteStatement",
        "rds-data:BeginTransaction",
        "rds-data:CommitTransaction",
        "rds-data:RollbackTransaction",
        "rds-data:DataApi",
        "rds-data:DescribeTable"
      ],
      "Resource": [
        "arn:${AWS::Partition}:rds:${AWS::Region}:${AWS::AccountId}:cluster:${DBClusterIdentifier}",
        "arn:${AWS::Partition}:rds:${AWS::Region}:${AWS::AccountId}:db:${DBInstanceIdentifier}"
      ]
    },
    {
      "Sid": "SecretsManagerRead",
      "Effect": "Allow",
      "Action": [
        "secretsmanager:GetSecretValue",
        "secretsmanager:DescribeSecret",
        "secretsmanager:ListSecrets"
      ],
      "Resource": [
        "arn:aws:secretsmanager:${AWS::Region}:${AWS::AccountId}:secret:${SecretName}-*"
      ]
    },
    {
      "Sid": "ECRAccess",
      "Effect": "Allow",
      "Action": [
        "ecr:GetAuthorizationToken",
        "ecr:BatchCheckLayerAvailability",
        "ecr:GetDownloadUrlForLayer",
        "ecr:BatchGetImage",
        "ecr:DescribeRepositories",
        "ecr:DescribeImages",
        "ecr:InitiateLayerUpload",
        "ecr:UploadLayerPart",
        "ecr:CompleteLayerUpload"
      ],
      "Resource": "*"
    }
  ]
}
```

---

### 3. API Gateway Authorizer Role

**Role Name**: `graphql-authorizer-role`

**Trust Policy**:
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Service": "apigateway.amazonaws.com"
      },
      "Action": "sts:AssumeRole"
    }
  ]
}
```

**Inline Policy**: `AuthorizerPolicy`
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "SecretsManagerRead",
      "Effect": "Allow",
      "Action": [
        "secretsmanager:GetSecretValue",
        "secretsmanager:DescribeSecret"
      ],
      "Resource": "arn:aws:secretsmanager:${AWS::Region}:${AWS::AccountId}:secret:JWT_SECRET"
    }
  ]
}
```

---

### 4. CloudFormation Deployment Role

**Role Name**: `graphql-deploy-role`

**Trust Policy**:
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "AWS": "arn:aws:iam::${AWS::AccountId}:user/${GitHubUser}"
      },
      "Action": "sts:AssumeRole"
    }
  ]
}
```

**Managed Policies**:
1. `AdministratorAccess` - Full access (temporary, removed after deployment)
2. `AmazonEC2ContainerRegistryPowerUser` - ECR management
3. `AWSLambda_FullAccess` - Lambda management
4. `AmazonRDSFullAccess` - RDS management

---

## VPC Security Configuration

### Security Groups

#### 1. RDS Security Group

**Name**: `graphql-rds-security-group`

**Inbound Rules**:
| Type | Protocol | Port | Source | Description |
|------|----------|------|--------|-------------|
| PostgreSQL | TCP | 5432 | Lambda Security Group | Lambda access |
| PostgreSQL | TCP | 5432 | ECS Task Security Group | ECS access |
| PostgreSQL | TCP | 5432 | Bastion Host SG | Admin access |

**Outbound Rules**:
| Type | Protocol | Port | Destination | Description |
|------|----------|------|-------------|-------------|
| All | All | All | 0.0.0.0/0 | Full access (required for RDS) |

#### 2. Lambda Security Group (if VPC-enabled)

**Name**: `graphql-lambda-security-group`

**Inbound Rules**:
| Type | Protocol | Port | Source | Description |
|------|----------|------|--------|-------------|
| All | All | All | VPC CIDR | Internal access |

**Outbound Rules**:
| Type | Protocol | Port | Destination | Description |
|------|----------|------|-------------|-------------|
| HTTPS | TCP | 443 | 0.0.0.0/0 | Secrets Manager |
| PostgreSQL | TCP | 5432 | RDS Security Group | RDS access |

#### 3. ECS Fargate Security Group

**Name**: `graphql-ecs-security-group`

**Inbound Rules**:
| Type | Protocol | Port | Source | Description |
|------|----------|------|--------|-------------|
| HTTP | TCP | 3000 | Load Balancer | App access |
| HTTPS | TCP | 3001 | Load Balancer | App access |

**Outbound Rules**:
| Type | Protocol | Port | Destination | Description |
|------|----------|------|-------------|-------------|
| All | All | All | VPC CIDR | Internal |
| HTTPS | TCP | 443 | 0.0.0.0/0 | Secrets Manager |
| PostgreSQL | TCP | 5432 | RDS Security Group | RDS access |

---

## VPC Configuration

### Subnets

```yaml
Subnets:
  PublicSubnet1: 10.0.1.0/24
  PublicSubnet2: 10.0.2.0/24
  PrivateSubnet1: 10.0.101.0/24
  PrivateSubnet2: 10.0.102.0/24

RouteTables:
  PublicRouteTable:
    - Internet Gateway for public subnets
  PrivateRouteTable:
    - NAT Gateway for private subnets
```

### Network ACLs

```yaml
NACL:
  - Name: graphql-nacl
  - Rules:
    - Type: Inbound
      Rule#: 100
      Protocol: TCP
      Port Range: 5432
      Source: 10.0.0.0/16
      Allow: TRUE
    
    - Type: Outbound
      Rule#: 100
      Protocol: TCP
      Port Range: 443
      Destination: 0.0.0.0/0
      Allow: TRUE
```

---

## Secrets Management

### AWS Secrets Manager Configuration

#### 1. Database Credentials Secret

**Secret Name**: `graphql-serverless/db-credentials`

**Secret Value**:
```json
{
  "username": "graphql_user",
  "password": "<GENERATED_PASSWORD>",
  "engine": "postgres",
  "host": "<RDS_ENDPOINT>",
  "port": "5432",
  "dbname": "graphql_db"
}
```

#### 2. JWT Secret

**Secret Name**: `graphql-serverless/jwt-secret`

**Secret Value**:
```json
{
  "secret": "<GENERATED_JWT_SECRET>",
  "algorithm": "HS256",
  "expiresIn": "1h"
}
```

### KMS Key Policy for Secrets Encryption

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowSecretsManagerUse",
      "Effect": "Allow",
      "Principal": {
        "Service": "secretsmanager.amazonaws.com"
      },
      "Action": [
        "kms:GenerateDataKey",
        "kms:Decrypt"
      ],
      "Resource": "*"
    },
    {
      "Sid": "EnableIAMUserPermissions",
      "Effect": "Allow",
      "Principal": {
        "AWS": "arn:aws:iam::${AWS::AccountId}:root"
      },
      "Action": "kms:*",
      "Resource": "*"
    }
  ]
}
```

---

## API Gateway Security

### API Key Configuration

```yaml
ApiKey:
  Name: graphql-api-key
  Description: API Key for GraphQL API
  Enabled: true
  StageKeys:
    - RestApiId: !Ref GraphQLApi
      StageName: !Ref StageName
```

### Usage Plan

```yaml
UsagePlan:
  APIKey: !Ref ApiKey
  Throttle:
    BurstLimit: 100
    RateLimit: 100
  Quota:
    Limit: 10000
    Period: MONTH
```

### CORS Configuration

```yaml
CorsConfiguration:
  AllowOrigin: "'*'"
  AllowHeaders: "'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token'"
  AllowMethods: "'GET,POST,OPTIONS'"
  MaxAge: 3600
```

---

## CloudFront Security

### OAI (Origin Access Identity)

```yaml
OAI:
  CloudFrontOAuth:
    Comment: OAI for GraphQL Serverless Frontend
    Enabled: true

OriginAccessIdentity:
  - OAI: !Ref OAI.CloudFrontOAuth
    S3OriginConfig:
      - OriginAccessIdentity: !Sub "origin-access-identity/cloudfront/${OAI.CloudFrontOAuth}"
```

### Origin Request Policy

```json
{
  "Comment": "Restrict headers sent to S3",
  "HeaderBehavior": "whitelist",
  "Headers": [
    "Host",
    "User-Agent"
  ],
  "QueryStringBehavior": "none",
  "CookieBehavior": "none"
}
```

---

## Security Best Practices

### 1. Principle of Least Privilege

- Lambda functions only access required RDS resources
- IAM roles use specific resource ARNs, not wildcards when possible
- Secrets Manager access limited to specific secret paths

### 2. Encryption

| Resource | Encryption Type | Key Source |
|----------|-----------------|------------|
| RDS Data | SSL/TLS | AWS RDS Default |
| RDS Storage | PGA | AWS Managed KMS Key |
| Secrets | PGA | AWS Managed KMS Key |
| S3 Bucket | PGA | Bucket Default |
| CloudFront | SSL/TLS | ACM Certificate |

### 3. Logging and Auditing

```yaml
CloudTrail:
  IsLogging: true
  EnableLogFileValidation: true
  SendToCloudWatchLogs: true
  CloudWatchLogsLogGroupArn: !GetAtt CloudTrailLogGroup.Arn

CloudWatchLogs:
  - LogGroup: /aws/lambda/graphql-*
    RetentionInDays: 30
  - LogGroup: /aws/ecs/graphql-*
    RetentionInDays: 30
  - LogGroup: /aws/rds/instance/*
    RetentionInDays: 30
```

### 4. Network Security

- RDS in private subnets, no public access
- Lambda and ECS in private subnets with VPC endpoints
- All external access through API Gateway or CloudFront

### 5. Monitoring and Alerting

**CloudWatch Alarms**:
```yaml
Alarms:
  - Name: LambdaErrorRate
    Metric: Errors
    Namespace: AWS/Lambda
    Threshold: 1
    ComparisonOperator: GreaterThanThreshold
    EvaluationPeriods: 1
    
  - Name: RDSCPUUtilization
    Metric: CPUUtilization
    Namespace: AWS/RDS
    Threshold: 80
    ComparisonOperator: GreaterThanThreshold
    EvaluationPeriods: 5
    
  - Name: HighLatency
    Metric: Duration
    Namespace: AWS/Lambda
    Threshold: 5000  # 5 seconds
    ComparisonOperator: GreaterThanThreshold
    EvaluationPeriods: 3
```

---

## GitHub Actions IAM Permissions

### OIDC Identity Provider Setup

```yaml
# In Terraform or CloudFormation
Provider:
  Type: OIDC
  Url: https://token.actions.githubusercontent.com
  ClientIDList:
    - sts.amazonaws.com
  
Role:
  Type: AWS
  ProviderArn: arn:aws:iam::${AccountId}:provider/github-actions
  RoleSessionName: GitHubActionsDeploy
  Principals:
    - Federated: arn:aws:iam::${AccountId}:oidc-provider/token.actions.githubusercontent.com
  Conditions:
    StringEquals:
      - token.actions.githubusercontent.com:sub:
        - repo:${GitHubOrg}/${GitHubRepo}:ref:refs/heads/main
    StringLike:
      - token.actions.githubusercontent.com:aud:
        - sts.amazonaws.com
```

### GitHub OIDC Policy

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "cloudformation:*",
        "s3:*",
        "lambda:*",
        "apigateway:*",
        "rds:*",
        "secretsmanager:*",
        "ssm:*",
        "logs:*",
        "cloudwatch:*",
        "iam:PassRole"
      ],
      "Resource": "*"
    }
  ]
}
```

---

## Security Audit Checklist

| Item | Status | Notes |
|------|--------|-------|
| IAM roles follow least privilege | ☐ | Review attached policies |
| Security groups restrictive | ☐ | Verify inbound rules |
| RDS in private subnet | ☐ | Confirm no public access |
| Secrets encrypted with KMS | ☐ | Verify key rotation |
| CloudTrail logging enabled | ☐ | Check log integrity |
| CloudWatch retention set | ☐ | 30 days minimum |
| CORS configured properly | ☐ | Restrict origins |
| WAF rules configured | ☐ | Rate limiting, IP blocking |
| SSL certificates valid | ☐ | ACM certificates |
| API keys enforced | ☐ | Usage plans active |
| VPC flow logs enabled | ☐ | For network monitoring |
| GuardDuty enabled | ☐ | Threat detection |

---

## Incident Response

### Security Incident Procedure

1. **Detection**: CloudWatch alarm triggers
2. **Containment**:
   - Disable affected IAM user/role
   - Block suspicious IP addresses
   - Rotate exposed secrets
3. **Investigation**:
   - Review CloudTrail logs
   - Analyze CloudWatch metrics
   - Check VPC flow logs
4. **Remediation**:
   - Apply security patches
   - Update IAM policies
   - Rotate all credentials
5. **Recovery**:
   - Restore from clean backup
   - Verify system integrity
   - Resume normal operations

### Secret Rotation Schedule

| Secret | Rotation Frequency | Method |
|--------|-------------------|--------|
| DB Password | Every 90 days | Automated script |
| JWT Secret | Every 180 days | Manual via Secrets Manager |
| API Keys | Every 90 days | Regenerate in GitHub |

---

## References

- [AWS IAM Best Practices](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html)
- [Lambda Security Best Practices](https://docs.aws.amazon.com/lambda/latest/dg/best-practices.html)
- [RDS Security Best Practices](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_Security.html)
- [CloudFormation IAM Policies](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/iam-policies-role-aliases.html)

---

*Version: 1.0*
*Document Hash: SHA256: security-hash-placeholder*
*Last Reviewed: December 2026*