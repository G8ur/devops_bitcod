# Documentation - GraphQL Serverless Architecture

## Table of Contents

1. [System Overview](#system-overview)
2. [How to Deploy and Test](#how-to-deploy-and-test)
3. [IAM Policies and Security](#iam-policies-and-security)
4. [CI/CD Pipeline](#cicd-pipeline)
5. [Database Setup](#database-setup)
6. [Monitoring and Rollback Strategy](#monitoring-and-rollback-strategy)

---

## System Overview

### Architecture Components

```
┌─────────────────────────────────────────────────────────────────────┐
│                        USER (Browser)                                │
└───────────────────────┬─────────────────────────────────────────────┘
                        │ HTTPS
                        ▼
┌─────────────────────────────────────────────────────────────────────┐
│                   CloudFront CDN + S3                                │
│                   (Frontend Hosting)                                 │
└─────────────────────────────────────────────────────────────────────┘
                        │ HTTPS
                        ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    API Gateway HTTP API                                │
│                  (GraphQL Endpoint)                                    │
└─────────────────┬───────────────────────┬───────────────────────────┘
                  │                       │
                  ▼                       ▼
┌───────────────────────────┐  ┌───────────────────────────┐
│    Lambda Functions       │  │  IAM Authorizer (JWT)     │
│  - Query Resolvers        │  │                          │
│  - Mutation Resolvers     │  └───────────────────────────┘
│  - Subscription Handlers  │               │
└─────────────────┬─────────┘               │ HTTPS
                  │                         │
                  ▼                         ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    Amazon RDS (PostgreSQL)                           │
│                  (Private Subnet - VPC)                              │
│                                                                    │
│  Tables: users, posts, subscriptions                                  │
└─────────────────────────────────────────────────────────────────────┘
```

### Data Model

```sql
-- Users table
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255),
    password_hash VARCHAR(255),
    role VARCHAR(50) DEFAULT 'user',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Posts table
CREATE TABLE posts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    content TEXT,
    author_id UUID REFERENCES users(id),
    published BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Subscriptions table
CREATE TABLE subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    topic VARCHAR(255) NOT NULL,
    connection_id VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP
);
```

---

## How to Deploy and Test

### Prerequisites

1. AWS Account with programmatic access
2. AWS CLI v2 installed
3. AWS SAM CLI installed
4. Node.js 20.x installed
5. GitHub account

### Quick Deployment

```bash
# Clone the repository
git clone <your-repo-url>
cd devops-graphql-assessment

# Install dependencies
npm install

# Deploy via SAM (interactive)
cd infrastructure
sam deploy --guided
```

### Deployment Steps

#### Step 1: Configure AWS Credentials

```bash
aws configure
# Enter Access Key ID
# Enter Secret Access Key
# Default region name: us-east-1
# Default output format: json
```

#### Step 2: Create GitHub Secrets

Navigate to your GitHub repository:
- Settings → Secrets and variables → Actions

Add these secrets:

| Secret Name | Description |
|-------------|-------------|
| `AWS_ACCESS_KEY_ID` | IAM access key |
| `AWS_SECRET_ACCESS_KEY` | IAM secret key |
| `AWS_ACCOUNT_ID` | Your AWS account ID |
| `AWS_REGION` | us-east-1 |
| `S3_BUCKET_NAME` | Will be auto-generated |
| `CLOUDFRONT_DISTRIBUTION_ID` | Will be auto-generated |
| `SLACK_WEBHOOK_URL` | For notifications |
| `JWT_SECRET` | Random string for JWT signing |

#### Step 3: Deploy via GitHub Actions

Push changes to the `main` branch:

```bash
git add .
git commit -m "Initial deployment"
git push origin main
```

GitHub Actions will automatically:
1. Run security scans
2. Build frontend and backend
3. Run tests
4. Deploy infrastructure
5. Update S3 content
6. Create CloudFront invalidation

### Testing the Deployment

#### Test Frontend

1. Open browser to the CloudFront URL (visible in CloudFormation outputs)
2. Navigate to different pages
3. Check console for GraphQL errors

```bash
# Get frontend URL
aws cloudformation describe-stacks --stack-name graphql-serverless-stack \
  --query 'Stacks[0].Outputs[?OutputKey==`FrontendUrl`].OutputValue' \
  --output text
```

#### Test GraphQL API

```bash
# Get API endpoint
API_URL=$(aws cloudformation describe-stacks --stack-name graphql-serverless-stack \
  --query 'Stacks[0].Outputs[?OutputKey==`GraphQLApiUrl`].OutputValue' \
  --output text)

# Test query
curl -X POST $API_URL \
  -H "Content-Type: application/json" \
  -d '{"query": "{ __typename }"}'
```

#### Test with GraphQL Playground

```bash
# Install GraphQL CLI
npm install -g graphql-cli

# Create endpoint file
echo '{
  "endpoint": "'$API_URL'",
  "schema": "type Query { __typename: String }"
}' > .graphqlrc.yml

# Test endpoint
graphql get-schema
```

---

## IAM Policies and Security

### IAM Roles Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                    IAM Roles for Lambda                              │
└─────────────────────────────────────────────────────────────────────┘
                          │
    ┌─────────────────────┼─────────────────────┐
    ▼                     ▼                     ▼
┌──────────┐        ┌──────────┐        ┌──────────┐
│ Query    │        │Mutation  │        │Auth      │
│Function   │        │Function   │        │Function   │
│Role      │        │Role      │        │Role      │
└────┬─────┘        └────┬─────┘        └────┬─────┘
     │                   │                   │
     └───────────────────┼───────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────────┐
│              Least Privilege Permissions                             │
│  - secretsmanager:GetSecretValue (for DB creds)                    │
│  - rds-db:connect, execute (for RDS)                                 │
│  - logs:CreateLogGroup, streams                                        │
│  - xray:PutTraceSegments, PutTelemetryRecord                          │
└─────────────────────────────────────────────────────────────────────┘
```

### Security Group Rules

#### RDS Security Group
```
Inbound:
  TCP 5432 ← Lambda Security Group
  TCP 5432 ← ECS Task Security Group
  
Outbound:
  All traffic → 0.0.0.0/0
```

#### ECS Task Security Group (Production)
```
Inbound:
  TCP 3000 ← Load Balancer (if used)
  
Outbound:
  HTTPS 443 → Secrets Manager
  TCP 5432 → RDS Security Group
```

### Secrets Management

```yaml
# Secrets stored in AWS Secrets Manager
/graphql-serverless/{stack-name}/db-credentials:
  - username: graphql_user
  - password: <auto-generated>
  - engine: postgres
  - host: <RDS_ENDPOINT>
  - port: 5432
  - dbname: graphql_db

/graphql-serverless/{stack-name}/jwt-secret:
  - secret: <random-32-char-string>
```

### VPC Configuration

```
VPC: 10.0.0.0/16
├── Public Subnet 1: 10.0.1.0/24 (NAT Gateway)
├── Public Subnet 2: 10.0.2.0/24 (NAT Gateway)
├── Private Subnet 1: 10.0.101.0/24 (RDS, Lambda VPC)
└── Private Subnet 2: 10.0.102.0/24 (ECS Fargate)
```

---

## CI/CD Pipeline

### Pipeline Flow

```
GitHub Push → GitHub Actions → Security Scan → Build → Test → Deploy → Verify
                                    │                                            │
                                    ▼                                            ▼
                            [Trivy, Gitleaks]                            [Notify Slack]
```

### Workflow Stages

#### 1. Security Scan
- Trivy vulnerability scanner
- Gitleaks for secrets detection
- ESLint for code quality

#### 2. Build
- Install dependencies
- Build frontend with Vite
- Package Lambda functions

#### 3. Test
- Unit tests for Lambda functions
- Lint checks
- Integration tests (optional)

#### 4. Deploy
- SAM deploy to AWS
- S3 sync for frontend
- CloudFront invalidation

#### 5. Verify
- Run post-deployment tests
- Send notifications

### Manual Approval for Production

```yaml
# In GitHub Actions workflow
prod-approval:
  environment:
    name: production
    url: ${{ needs.deploy.outputs.api_endpoint }}
```

### Rollback on Failure

The pipeline includes automatic rollback:

```bash
# Rollback command (executed on failure)
aws cloudformation update-stack \
  --stack-name graphql-serverless-stack \
  --use-previous-template
```

---

## Database Setup

### RDS Configuration

| Setting | Value |
|---------|-------|
| Engine | PostgreSQL 15.7 |
| Instance Class | db.t4g.micro (dev) / db.t4g.small (prod) |
| Storage | 20 GB GP3 (auto-extend to 100 GB) |
| Backup | 7 days retention |
| Multi-AZ | Enabled in production |
| IAM Auth | Enabled |
| Encryption | PGA at rest |

### Database Initialization

```sql
-- Run on RDS instance
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Create tables (see schema above)
-- Create users table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255),
    password_hash VARCHAR(255),
    role VARCHAR(50) DEFAULT 'user',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create posts table
CREATE TABLE IF NOT EXISTS posts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    content TEXT,
    author_id UUID REFERENCES users(id),
    published BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_posts_author ON posts(author_id);
CREATE INDEX IF NOT EXISTS idx_posts_published ON posts(published);
```

### Database Credentials Rotation

```bash
# Manual rotation (automated via Secrets Manager rotation lambda)
aws secretsmanager rotate-secret \
  --secret-id graphql-serverless/db-credentials \
  --rotation-lambda-arn arn:aws:lambda:us-east-1:123456789012:function:SecretRotation
```

---

## Monitoring and Rollback Strategy

### CloudWatch Monitoring

#### Metrics Collected

```
Lambda Functions:
  - Invocations
  - Errors
  - Duration
  - Throttles
  - ConcurrentExecutions

RDS:
  - CPUUtilization
  - DatabaseConnections
  - FreeStorageSpace
  - ReadIOPS
  - WriteIOPS

ECS Fargate:
  - CPUUtilization
  - Memory Utilization
  - ServiceDesiredCount
  - ServiceRunningCount
```

#### CloudWatch Alarms

```yaml
LambdaErrorAlarm:
  Metric: Errors
  Threshold: > 1 error in 5 minutes
  Action: SNS to devops channel

RDSCPUAlarm:
  Metric: CPUUtilization
  Threshold: > 80% for 5 consecutive periods
  Action: SNS to devops channel

HighLatencyAlarm:
  Metric: Duration
  Threshold: > 5 seconds
  Action: SNS to devops channel

RDSConnectionAlarm:
  Metric: DatabaseConnections
  Threshold: > 90% of max connections
  Action: SNS to devops channel
```

#### Dashboard

```bash
# Create monitoring dashboard
aws cloudwatch put-dashboard --dashboard-name graphql-monitoring \
  --dashboard-body file://dashboard.json
```

### X-Ray Tracing

Enable X-Ray for distributed tracing:

```yaml
# In SAM template
Environment:
  Variables:
    AWS_XRAY_DAEMON_ADDRESS: 127.0.0.1:2000
    AWS_XRAY_MISSING_PACKET_BEHAVIOR: RUNTIME_ERROR
```

### Rollback Strategy

#### Manual Rollback Steps

1. **Identify the Problem**
   ```bash
   # Check recent deployments
   aws cloudformation describe-stacks --stack-name graphql-serverless-stack \
     --query 'Stacks[0].LastUpdatedTime'
   ```

2. **Rollback to Previous Version**
   ```bash
   # Option 1: Stack rollback
   aws cloudformation update-stack \
     --stack-name graphql-serverless-stack \
     --use-previous-template
   
   # Option 2: Git rollback
   git checkout <previous-commit>
   git push origin main --force-with-lease
   ```

3. **Database Migration Rollback**
   ```bash
   # If using Prisma migrations
   npx prisma migrate deploy --rollback
   
   # Or run reverse migrations manually
   psql -h <endpoint> -U admin -d graphql_db -c "SELECT * FROM rollback_migrations;"
   ```

4. **Verify Rollback**
   ```bash
   # Test endpoint
   curl -X POST $API_URL -H "Content-Type: application/json" -d '{"query":"{ __typename }"}'
   ```

#### Automated Rollback (GitHub Actions)

```yaml
rollback:
  if: failure() && github.ref == 'refs/heads/main'
  runs-on: ubuntu-latest
  steps:
    - name: Configure AWS credentials
      uses: aws-actions/configure-aws-credentials@v4
      with:
        role-to-assume: arn:aws:iam::${{ secrets.AWS_ACCOUNT_ID }}:role/GitHubActionsDeployRole
        aws-region: us-east-1
    
    - name: Rollback to previous deployment
      run: |
        aws cloudformation update-stack \
          --stack-name ${{ env.STACK_NAME }} \
          --use-previous-template
```

### Health Checks

```bash
# Lambda health check
aws lambda get-function --function-name graphql-serverless-stack-QueryFunction \
  --query 'Configuration.LastModified'

# RDS health check
aws rds describe-db-instances --db-instance-identifier graphql-serverless-stack-db

# S3 bucket health check
aws s3api head-bucket --bucket <frontend-bucket-name>
```

### Incident Response Flow

```
1. Alert Triggered (CloudWatch Alarm)
         │
         ▼
2. Notification to Slack (#devops-alerts channel)
         │
         ▼
3. Devops On-Call Notified
         │
         ▼
4. Root Cause Analysis
   │
   ├── Check CloudWatch Logs
   ├── Check X-Ray Traces
   └── Check Application Metrics
         │
         ▼
5. Decision Point
   │
   ├── Minor Issue: Apply Hot Fix
   └── Major Issue: Initiate Rollback
         │
         ▼
6. Post-Incident Review
         │
         ▼
7. Update Runbooks/Documentation
```

---

## Video Demo Script

### Introduction (1 minute)

"Welcome to our GraphQL Serverless Architecture demo. Today I'll show you how we've built a scalable, cost-effective GraphQL backend on AWS with RDS integration, CI/CD automation, and comprehensive monitoring."

### Architecture Overview (2 minutes)

1. Show ARCHITECTURE.md diagram
2. Explain each component:
   - Frontend: React app on S3 + CloudFront
   - Backend: Lambda functions via API Gateway
   - Database: RDS PostgreSQL in private subnet
   - Security: IAM, VPC, Secrets Manager

### Deployment Demo (3 minutes)

1. Show GitHub repository
2. Push a change to main branch
3. Walk through GitHub Actions workflow
4. Show SAM template
5. Demonstrate SAM CLI deploy

### Security Features (2 minutes)

1. Show IAM policy structure
2. Explain Secrets Manager integration
3. Demonstrate VPC security groups
4. Show API Gateway authorizer

### Monitoring Demo (2 minutes)

1. Show CloudWatch dashboard
2. Demonstrate alarm creation
3. Show X-Ray tracing
4. Explain rollback process

### Testing Demo (1 minute)

1. Hit GraphQL endpoint with curl
2. Show frontend working
3. Demonstrate error handling

### Conclusion (1 minute)

"This architecture provides a production-ready, serverless GraphQL solution with automatic scaling, security best practices, and comprehensive observability. Thank you!"

---

## Additional Resources

- [AWS SAM CLI Documentation](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/what-is-sam.html)
- [Apollo Server Documentation](https://www.apollographql.com/docs/)
- [AWS Well-Architected Framework](https://aws.amazon.com/architecture/well-architected/)
- [GraphQL Specification](https://spec.graphql.org/)

---

*Version: 1.0*
*Last Updated: December 2026*