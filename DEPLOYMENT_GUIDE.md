# Deployment Guide

## Prerequisites

Before deploying, ensure you have the following:

1. **AWS CLI** installed and configured
2. **AWS SAM CLI** installed
3. **Node.js 20.x** installed
4. **npm** or **yarn** package manager
5. **GitHub account** with repository access
6. **AWS credentials** with appropriate permissions

### Install Prerequisites

```bash
# Install AWS CLI (if not installed)
curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "awscliv2.zip"
unzip awscliv2.zip
sudo ./aws/install

# Configure AWS CLI
aws configure
# Enter Access Key ID, Secret Access Key, Region, Output format

# Install AWS SAM CLI
brew tap aws/tap
brew install aws-sam-cli

# Or for Linux x86_64:
wget "https://github.com/aws/aws-sam-cli/releases/latest/download/aws-sam-cli-linux-x86_64.tar.gz"
tar -xvzf aws-sam-cli-linux-x86_64.tar.gz
cd aws-sam-cli-linux-x86_64
sudo ./install

# Install Node.js 20.x
curl -fsSL https://rpm.nodesource.com/setup_20.x | sudo bash -
sudo yum install -y nodejs

# Verify installations
sam --version
node --version
npm --version
aws --version
```

## Step 1: Clone and Initialize Project

```bash
cd /home/magician/Desktop/Devops_assement

# Initialize git repository (if not already)
git init
git remote add origin <YOUR_GITHUB_REPO_URL>

# Install frontend dependencies
cd frontend
npm install
cd ..

# Install backend dependencies
cd lambda-functions
npm install
cd ../infrastructure
npm install
```

## Step 2: Configure GitHub Secrets

Go to your GitHub repository Settings → Secrets and variables → Actions

Add the following secrets:

| Secret Name | Value | Description |
|-------------|-------|-------------|
| AWS_ACCESS_KEY_ID | Your AWS Access Key | IAM user credentials |
| AWS_SECRET_ACCESS_KEY | Your AWS Secret Key | IAM user credentials |
| AWS_REGION | us-east-1 | AWS region |
| DB_PASSWORD | PostgreSQL password | RDS database password |
| JWT_SECRET | Random secret string | JWT signing key |
| GITHUB_TOKEN | Auto-generated | For self-referencing |

## Step 3: Deploy Infrastructure (SAM)

```bash
cd /home/magician/Desktop/Devops_assement/infrastructure

# Validate SAM template
sam validate

# Build SAM application
sam build

# Deploy (first time - will prompt for guided parameters)
sam deploy --guided
```

### SAM Deployment Parameters

During guided deployment, provide:

- **Stack name**: `graphql-serverless-stack`
- **AWS Region**: `us-east-1`
- **Parameter Profile**: `dev` (or `prod`)
- **Confirm changes before deploy**: `Y`
- **Allow SAM to create roles**: `Y`
- **Save arguments to a configuration file**: `Y` (creates `samconfig.toml`)

## Step 4: Deploy Frontend to S3

```bash
cd /home/magician/Desktop/Devops_assement/frontend

# Build React application
npm run build

# Configure S3 bucket (created by SAM)
S3_BUCKET=$(aws cloudformation describe-stacks --stack-name graphql-serverless-stack --query 'Stacks[0].Outputs.S3BucketName.Value' --output text)

# Sync build files to S3
aws s3 sync build/ s3://$S3_BUCKET --delete

# Configure CloudFront distribution
DISTRIBUTION_ID=$(aws cloudfront list-distribution --query "DistributionList.Items[?Comment=='GraphQL Serverless Frontend'].Id" --output text)

# Create CloudFront invalidation
aws cloudfront create-invalidation --distribution-id $DISTRIBUTION_ID --paths "/*"
```

## Step 5: Verify Deployment

### Check CloudFormation Stack

```bash
aws cloudformation describe-stacks --stack-name graphql-serverless-stack
```

### Test GraphQL Endpoint

```bash
# Get API endpoint from CloudFormation outputs
API_ENDPOINT=$(aws cloudformation describe-stacks --stack-name graphql-serverless-stack --query 'Stacks[0].Outputs.GraphQLApiUrl.Value' --output text)

# Test query
curl -X POST $API_ENDPOINT \
  -H "Content-Type: application/json" \
  -d '{"query": "{ __typename }"}'
```

### Test Frontend

```bash
# Get CloudFront domain
CLOUDFRONT_DOMAIN=$(aws cloudfront list-distributions --query "DistributionList.Items[?Comment=='GraphQL Serverless Frontend'].DomainName" --output text)

echo "Frontend URL: https://$CLOUDFRONT_DOMAIN"
```

## Step 6: GitHub Actions CI/CD Setup

The GitHub Actions workflow `.github/workflows/deploy.yml` will automatically:

1. Run on push to `main` branch
2. Build frontend and backend
3. Run tests
4. Deploy infrastructure
5. Update S3 content
6. Create CloudFront invalidation

### Trigger Manual Deploy

```bash
# From GitHub UI: Actions → deploy → Run workflow
```

## Environment-Specific Deployments

### Development Environment

```bash
cd infrastructure
sam deploy --config-env dev
```

### Production Environment

```bash
cd infrastructure
sam deploy --config-env prod
```

### Configuration Files

- `samconfig.toml.dev` - Development settings
- `samconfig.toml.prod` - Production settings

## Database Migration

```bash
# Connect to RDS instance
RDS_ENDPOINT=$(aws cloudformation describe-stacks --stack-name graphql-serverless-stack --query 'Stacks[0].Outputs.RDSEndpoint.Value' --output text)

# Run migrations
cd lambda-functions
npx prisma migrate deploy
```

## Monitoring Setup

### Enable CloudWatch Alarms

```bash
# Deploy monitoring stack
cd infrastructure
sam deploy -t monitoring.yaml --stack-name graphql-monitoring
```

### View CloudWatch Logs

```bash
# Lambda logs
aws logs tail /aws/lambda/graphql-serverless-stack-QueryFunction

# RDS logs
aws cloudwatch describe-alarms --alarm-name-prefix graphql
```

## Rollback Procedure

### Method 1: Stack Rollback

```bash
# Rollback to previous stack version
aws cloudformation update-stack --stack-name graphql-serverless-stack --use-previous-template
```

### Method 2: Git-based Rollback

```bash
# Revert to previous commit
git checkout <previous-commit-hash>
git push origin main --force-with-lease

# GitHub Actions will automatically redeploy
```

### Method 3: SAM Rollback

```bash
# Rollback to specific version
sam deploy --stack-dev-endpoint <previous-version>
```

## Troubleshooting

### Common Issues

1. **Permission Denied**
   ```bash
   # Check AWS credentials
   aws sts get-caller-identity
   
   # Verify IAM user has required permissions
   ```

2. **S3 Sync Failed**
   ```bash
   # Check bucket permissions
   aws s3api get-bucket-policy --bucket <bucket-name>
   
   # Verify S3 static website hosting enabled
   ```

3. **Lambda Timeout**
   ```bash
   # Increase timeout in template.yaml
   # Timeout: 30 (seconds)
   ```

4. **RDS Connection**
   ```bash
   # Verify security group allows Lambda access
   # Check RDS is in correct subnet
   ```

### Log Access

```bash
# View recent Lambda logs
sam logs -n "QueryFunction" --stack-name graphql-serverless-stack --tail

# CloudWatch Logs Insights query
aws logs start-query \
  --log-group-names /aws/lambda/graphql-serverless-stack-QueryFunction \
  --query-string "fields @timestamp, @message | sort @timestamp desc | limit 20" \
  --start-time $(($(date +%s) - 3600)) \
  --end-time $(date +%s)
```

## Clean Up (Optional)

```bash
# Delete entire stack
aws cloudformation delete-stack --stack-name graphql-serverless-stack

# Delete S3 bucket content
aws s3 rm s3://<bucket-name> --recursive

# Delete ECR repository (if created)
aws ecr delete-repository --repository-name graphql-serverless --force
```

---

## Quick Start Cheat Sheet

```bash
# 1. Build frontend
cd frontend && npm run build

# 2. Build SAM
cd ../infrastructure && sam build

# 3. Deploy all
sam deploy --guided

# 4. Sync frontend
S3_BUCKET=$(aws cloudformation describe-stacks --stack-name graphql-serverless-stack --query 'Stacks[0].Outputs.S3BucketName.Value' --output text)
aws s3 sync ../frontend/build/ s3://$S3_BUCKET --delete
```

---

*Version: 1.0*
*Last Updated: December 2026*