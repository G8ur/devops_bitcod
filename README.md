# DevOps GraphQL Serverless Architecture Assessment

A comprehensive serverless GraphQL implementation on AWS with RDS integration, CI/CD pipeline, and monitoring.

## Project Structure

```
devops-graphql-assessment/
├── README.md                          # This file
├── ARCHITECTURE.md                    # System architecture overview
├── DEPLOYMENT_GUIDE.md                # Step-by-step deployment guide
├── DOCUMENTATION.md                   # Complete project documentation
├── IAM_POLICIES.md                    # IAM roles and security policies
├── MONITORING.md                      # CloudWatch monitoring setup
├── DATABASE_SETUP.md                  # RDS database configuration
├── ROLLBACK_STRATEGY.md               # Rollback procedures
│
├── frontend/                          # React frontend application
│   ├── index.html
│   ├── vite.config.ts
│   ├── tsconfig.json
│   ├── package.json
│   ├── README.md
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── apollo/
│       │   └── client.ts
│       ├── components/
│       │   └── Layout.tsx
│       ├── pages/
│       │   ├── Home.tsx
│       │   ├── Login.tsx
│       │   ├── Users.tsx
│       │   ├── Posts.tsx
│       │   └── NotFound.tsx
│       └── hooks/
│
├── lambda-functions/                  # AWS Lambda functions
│   ├── package.json
│   └── src/
│       ├── query.js          # GraphQL query resolver
│       ├── mutation.js       # GraphQL mutation resolver
│       ├── subscription.js   # GraphQL subscription handler
│       └── authorizer.js     # JWT authorizer for API Gateway
│
├── infrastructure/                    # AWS SAM infrastructure
│   ├── template.yaml            # CloudFormation SAM template
│   ├── package.json
│   └── samconfig.toml           # SAM deployment configurations
│
└── .github/
    └── workflows/
        └── deploy.yml           # GitHub Actions CI/CD pipeline
```

## Quick Start

### Prerequisites

1. AWS Account with programmatic access
2. AWS CLI v2 installed
3. AWS SAM CLI installed
4. Node.js 20.x installed
5. GitHub account

### Deploy with GitHub Actions

1. Fork this repository to your GitHub account
2. Configure GitHub Secrets:
   - `AWS_ACCESS_KEY_ID`
   - `AWS_SECRET_ACCESS_KEY`
   - `AWS_ACCOUNT_ID`
   - `AWS_REGION` (default: us-east-1)
3. Push to `main` branch to trigger deployment

### Deploy Manually

```bash
# Clone and install
git clone <repo-url>
cd devops-graphql-assessment

# Deploy infrastructure
cd infrastructure
sam deploy --guided

# Deploy frontend
cd ../frontend
npm install && npm run build
# Sync to S3 bucket created by SAM
```

## Components Overview

### Frontend (React)

- **Location**: `frontend/`
- **Framework**: React 18 + Vite
- **Language**: TypeScript
- **Features**:
  - Apollo Client for GraphQL
  - React Router for navigation
  - Responsive design
  - JWT authentication

### Backend (AWS Lambda)

- **Location**: `lambda-functions/src/`
- **Runtime**: Node.js 20.x
- **Resolvers**:
  - `query.js` - Read operations
  - `mutation.js` - Write operations
  - `subscription.js` - Real-time subscriptions
  - `authorizer.js` - JWT token validation

### Infrastructure (AWS SAM)

- **Location**: `infrastructure/template.yaml`
- **Services**:
  - API Gateway HTTP API
  - Lambda Functions
  - RDS PostgreSQL
  - S3 + CloudFront
  - ECS Fargate (production)
  - IAM Roles
  - CloudWatch

### CI/CD Pipeline

- **Location**: `.github/workflows/deploy.yml`
- **Stages**:
  1. Security Scan (Trivy, Gitleaks)
  2. Build & Test
  3. Docker Image Build
  4. Infrastructure Deploy
  5. Frontend Deploy
  6. Integration Tests
  7. Notifications

## Documentation

| Document | Description |
|----------|-------------|
| [ARCHITECTURE.md](ARCHITECTURE.md) | System architecture diagram and component details |
| [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) | Step-by-step deployment instructions |
| [DOCUMENTATION.md](DOCUMENTATION.md) | Complete project documentation |
| [IAM_POLICIES.md](IAM_POLICIES.md) | IAM roles, policies, and security configuration |
| [MONITORING.md](MONITORING.md) | CloudWatch logs, metrics, alarms, and dashboards |
| [DATABASE_SETUP.md](DATABASE_SETUP.md) | RDS setup, schema, and best practices |
| [ROLLBACK_STRATEGY.md](ROLLBACK_STRATEGY.md) | Rollback procedures and runbook |

## API Endpoints

After deployment:

| Endpoint | Purpose | Method |
|----------|---------|--------|
| `/query` | GraphQL queries | POST |
| `/mutation` | GraphQL mutations | POST |
| `/subscription` | GraphQL subscriptions | POST/WebSocket |
| `/` | JWT authentication | Lambda Authorizer |

### Example GraphQL Query

```bash
curl -X POST https://your-api-id.execute-api.us-east-1.amazonaws.com/dev/query \
  -H "Content-Type: application/json" \
  -d '{"query": "{ __typename userCount postCount }"}'
```

## Monitoring

### CloudWatch Metrics

- Lambda: Invocations, Errors, Duration
- RDS: CPUUtilization, DatabaseConnections, FreeStorageSpace
- API Gateway: Count, Latency, 4xx/5xx Errors

### View Metrics

```bash
# Lambda metrics
aws cloudwatch get-metric-statistics \
  --namespace AWS/Lambda \
  --metric-name Invocations \
  --dimensions Name=FunctionName,Value=your-function-name \
  --start-time $(date -u -d '1 hour ago' '+%Y-%m-%dT%H:%M:%SZ') \
  --end-time $(date -u '+%Y-%m-%dT%H:%M:%SZ') \
  --period 300 \
  --statistics Sum
```

## Testing

### Frontend Tests

```bash
cd frontend
npm run lint
npm test
```

### Lambda Function Tests

```bash
cd lambda-functions
npm run test:unit
```

### Integration Tests

```bash
# After deployment
curl -X POST $API_URL -H "Content-Type: application/json" -d '{"query": "{ __typename }"}'
```

## Cost Optimization

| Service | Cost Optimization |
|---------|------------------|
| Lambda | Pay per execution, provisioned concurrency |
| RDS | Auto-pause, reserved instances |
| S3 | Lifecycle policies, compression |
| CloudFront | Cache TTL, edge locations |

## Deployment Stages

| Stage | Stack Name | Features |
|-------|------------|----------|
| Development | graphql-serverless-dev | Full stack, no Multi-AZ |
| Staging | graphql-serverless-staging | Preview, same config as prod |
| Production | graphql-serverless-prod | Multi-AZ, monitoring, alerts |

## Troubleshooting

### Common Issues

1. **Lambda Timeout**
   - Increase timeout in `template.yaml`
   - Optimize database queries

2. **RDS Connection**
   - Verify security group rules
   - Check subnet placement

3. **CloudFront Cache**
   - Create new invalidation: `aws cloudfront create-invalidation --paths "/*"`

4. **Authentication Errors**
   - Verify JWT secret in Secrets Manager
   - Check token expiration

### Logs

```bash
# Lambda logs
sam logs -n "QueryFunction" --stack-name graphql-serverless-stack

# RDS logs
aws rds describe-db-log-files --db-instance-identifier your-db-instance
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests
5. Submit a pull request

## License

MIT License

---

## For Video Demo Script

See `VIDEO_DEMO_SCRIPT.md` for a comprehensive presentation guide.

### Key Points to Cover:

1. **Architecture Overview** (2 mins)
   - Show ARCHITECTURE.md diagram
   - Explain each component

2. **Deployment Process** (3 mins)
   - Walk through GitHub Actions workflow
   - Show SAM template
   - Demonstrate live deployment

3. **Security Implementation** (2 mins)
   - IAM policies
   - VPC configuration
   - Secrets Manager

4. **Monitoring** (2 mins)
   - CloudWatch dashboards
   - Alarm configurations

5. **API Usage** (1 min)
   - GraphQL queries/mutations
   - Frontend interaction

6. **Q&A** (2 mins)

---

*Version: 1.0*
*Last Updated: December 2026*