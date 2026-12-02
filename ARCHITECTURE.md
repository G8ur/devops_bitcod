# DevOps GraphQL Serverless Architecture - Architecture Diagram

## System Overview

This document describes the complete architecture for a serverless GraphQL-based application deployed on AWS with RDS integration.

## Architecture Diagram (Mermaid)

```
graph TD
    subgraph "Internet"
        USER[User/Browser]
    end

    subgraph "AWS"
        subgraph "Frontend"
            S3[Amazon S3 - Static Hosting<br/>CloudFront CDN<br/>SSL Certificate]
        end

        subgraph "API Layer"
            API_Gateway[API Gateway<br/>HTTP API for GraphQL]
            APP_FQDN[app GraphQL Server]
        end

        subgraph "Compute Layer"
            subgraph "Lambda Functions"
                LAMBDA_RESolvers[Lambda Resolvers<br/>TypeScript/Node.js]
                LAMBDA_AUTH[Lambda Authorizer<br/>JWT Validation]
                LAMBDA_SUB[Subscription Handler<br/>WebSocket/API]
            end

            subgraph "ECS Fargate"
                ECS_APP[ECS Fargate Service<br/>Private GraphQL Server]
            end
        end

        subgraph "Data Layer"
            RDS[RDS PostgreSQL<br/>Private Subnet<br/>SSL/TLS]
            SECRETS[Secrets Manager<br/>DB Credentials]
            PARAMS[SSM Parameter Store<br/>Config Values]
        end

        subgraph "DevOps"
            GITHUB[GitHub Repository<br/>CI/CD Pipeline]
            GH_ACTIONS[GitHub Actions<br/>Build, Test, Deploy]
            SAM[Serverless SAM<br/>Infrastructure as Code]
        end

        subgraph "Monitoring"
            CLOUDWATCH[CloudWatch<br/>Logs & Metrics<br/>Alarms & Dashboard]
            XRAY[X-Ray<br/>Tracing]
        end

        subgraph "Security"
            IAM[IAM Roles & Policies]
            VPC[VPC<br/>Subnets & Security Groups]
            WAF[WAFF<br/>Rate Limiting<br/>IP Blocking]
        end
    end

    %% Connections
    USER -->|HTTPS| S3
    USER -->|HTTPS| API_Gateway
    S3 -->|API Calls| API_Gateway
    
    API_Gateway --> LAMBDA_AUTH
    API_Gateway --> LAMBDA_RESolvers
    API_Gateway --> LAMBDA_SUB
    
    API_Gateway --> APP_FQDN
    
    LAMBDA_RESolvers --> RDS
    LAMBDA_AUTH --> SECRETS
    LAMBDA_SUB --> RDS
    
    APP_FQDN --> VPC_RDS[VPC RDS Connection]
    VPC_RDS --> RDS
    
    RDS --> SECRETS
    
    GITHUB -->|Source Code| GH_ACTIONS
    GH_ACTIONS --> SAM
    SAM --> ECS_APP
    SAM --> LAMBDA_RESolvers
    
    LAMBDA_RESolvers --> CLOUDWATCH
    ECS_APP --> CLOUDWATCH
    RDS --> CLOUDWATCH
    
    LAMBDA_RESolvers --> XRAY
    ECS_APP --> XRAY
    
    LAMBDA_RESolvers --> IAM
    ECS_APP --> IAM
    RDS --> IAM
    
    USER -.->|Request| WAF
    API_Gateway -.->|Request| WAF
```

## Component Details

### 1. Frontend (React Application)
- **Hosting**: Amazon S3 with Static Website Hosting
- **CDN**: CloudFront Distribution for low-latency access
- **SSL**: ACM Certificate for HTTPS
- **Caching**: S3 caching + CloudFront edge caching
- **Access Control**: CloudFront OAC (Origin Access Control)

### 2. Backend - API Gateway
- **Type**: HTTP API (cost-optimized)
- **Protocol**: GraphQL over HTTP POST
- **Authentication**: Lambda Authorizer for JWT validation
- **Rate Limiting**: API Gateway throttling

### 3. Lambda Functions
- **Runtime**: Node.js 20.x, TypeScript
- **Purpose**: 
  - Resolver functions for queries
  - Mutation handlers
  - Subscription WebSocket handlers
- **Deployment**: AWS SAM CLI
- **Scaling**: Automatic (provisioned concurrency optional)

### 4. ECS Fargate GraphQL Server
- **Purpose**: Private GraphQL server for direct queries
- **Configuration**:
  - Private subnet deployment
  - Security Group: Allow inbound from VPC only
  - IAM Task Role with RDS access
- **Scaling**: Auto Scaling based on CPU/Memory

### 5. RDS Database (PostgreSQL)
- **Engine**: PostgreSQL 15
- **Instance Type**: db.t4g.micro (dev) / db.t4g.small (prod)
- **Deployment**: Private subnet within VPC
- **Security**: 
  - SSL/TLS encryption in transit
  - PGA encryption at rest
  - IAM authentication enabled

### 6. CI/CD Pipeline (GitHub Actions)
```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│  GitHub     │────▶│  GitHub     │────▶│  AWS        │
│  Push/PR    │     │  Actions    │     │  Resources  │
└─────────────┘     └─────┬───────┘     └─────┬───────┘
                          │                     │
                          ▼                     ▼
                   ┌─────────────┐     ┌─────────────┐
                   │  Build &    │     │  Deploy     │
                   │  Test       │────▶│  (SAM)      │
                   └─────────────┘     └─────────────┘
```

### 7. Security Configuration
- **IAM Roles**:
  - Lambda execution role
  - ECS task role
  - RDS access role
- **VPC**:
  - Public subnet (NAT Gateway)
  - Private subnets (RDS, Lambda VPC)
  - Security Groups
- **Secrets**: AWS Secrets Manager for database credentials

### 8. Monitoring
- **CloudWatch Logs**: All Lambda functions, ECS tasks
- **CloudWatch Metrics**:
  - Lambda: Invocations, Errors, Duration, Throttles
  - RDS: CPU, Memory, Connections, Disk
  - ECS: CPU/Memory utilization
- **CloudWatch Alarms**:
  - Lambda error rate > 1%
  - RDS CPU > 80%
  - High latency alerts

## Data Flow

1. **Query Request**:
   ```
   User → CloudFront → S3 → API Gateway → Lambda → RDS
                                    ↓
                             Response → Lambda → API Gateway → Response
   ```

2. **Mutation Request**:
   ```
   User → API Gateway → Lambda Authorizer → Lambda → RDS (Write) → Response
   ```

3. **Subscription**:
   ```
   User → WebSocket Connection → Lambda → RDS
   ```

## Environment Variables

| Variable | Source | Description |
|----------|--------|-------------|
| DB_HOST | Secrets Manager | RDS endpoint |
| DB_PORT | SSM Parameter | Database port |
| DB_NAME | Secrets Manager | Database name |
| DB_USER | Secrets Manager | Database user |
| DB_PASSWORD | Secrets Manager | Database password |
| JWT_SECRET | Secrets Manager | JWT signing secret |
| GITHUB_TOKEN | GitHub Secrets | For deployment |

## Deployment Stages

```
GitHub → [CI: Build/Test] → [Staging Deploy] → [Manual Approve] → [Prod Deploy]
```

## Rollback Strategy

1. **Code-based rollback**: Revert to previous git tag/commit
2. **SAM stack rollback**: Use `sam deploy --rollback`
3. **Database migration rollback**: Apply reverse migrations
4. **Blue/Green deployment**: Route traffic between versions

---

## Cost Optimization Notes

- **S3 + CloudFront**: Pay only for requests and data transfer
- **Lambda**: Pay per execution and duration
- **RDS**: Reserved instances, auto-pause capability
- **ECS Fargate**: Pay for vCPU and memory seconds

---

*Architecture Diagram Generated: December 2026*
*AWS Region: us-east-1 (configurable)*