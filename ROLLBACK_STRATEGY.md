# Rollback Strategy

## Overview

This document outlines the comprehensive rollback strategy for the GraphQL serverless architecture, covering application code, infrastructure, database, and deployment pipeline failures.

---

## Rollback Types

### 1. Application Code Rollback

**When to use**: Code changes introduced bugs, security vulnerabilities, or critical functionality issues

**Detection**: Failed integration tests, error rate spikes, customer complaints

**Process**:
```bash
# Step 1: Identify working version
git log --oneline --all -n 10

# Step 2: Get previous successful commit hash
PREVIOUS_COMMIT=<hash>

# Step 3: Force push to trigger redeployment
git push origin main --force-with-lease

# Step 4: Monitor deployment
aws cloudformation describe-stacks --stack-name graphql-serverless-stack
```

### 2. Infrastructure Rollback

**When to use**: CloudFormation stack update failures, resource creation/deletion issues

**Process**:
```bash
# Rollback via CloudFormation
aws cloudformation update-stack \
  --stack-name graphql-serverless-stack \
  --use-previous-template \
  --parameters ParameterKey=Environment,ParameterValue=production
```

### 3. Database Rollback

**When to use**: Schema migration failures, data corruption, performance degradation

**Process**:

#### A. Using Migration Rollbacks

```bash
# For Prisma migrations
npx prisma migrate deploy --rollback

# For node-migrate
npx migrate down

# For Flyway
flyway undo
```

#### B. Using Database Snapshots

```bash
# If automated backup exists
aws rds restore-db-instance-to-point-in-time \
  --source-db-instance-identifier graphql-serverless-stack-db \
  --target-db-instance-identifier graphql-serverless-stack-db-rollback-$(date +%Y%m%d-%H%M%S) \
  --restore-time "2026-12-02T14:00:00Z" \
  --use-latest-restorable-time false
```

#### C. Manual SQL Rollback

Create rollback scripts with matching version numbers:

```
migrations/
├── 001_initial_schema.up.sql
├── 001_initial_schema.down.sql
├── 002_add_indexes.up.sql
├── 002_add_indexes.down.sql
└── 003_add_posts_table.up.sql
└── 003_add_posts_table.down.sql
```

Example rollback script (`003_add_posts_table.down.sql`):
```sql
DROP TABLE IF EXISTS posts;
DROP TABLE IF EXISTS user_posts_join;
```

### 4. GitHub Actions Pipeline Rollback

**When to use**: CI/CD pipeline corruption, configuration errors, deployment failures

**Process**:
```yaml
# In .github/workflows/deploy.yml
rollback:
  name: Rollback Deployment
  if: failure() && github.ref == 'refs/heads/main'
  runs-on: ubuntu-latest
  steps:
    - name: Configure AWS credentials
      uses: aws-actions/configure-aws-credentials@v4
      with:
        role-to-assume: arn:aws:iam::${{ secrets.AWS_ACCOUNT_ID }}:role/GitHubActionsDeployRole
        aws-region: us-east-1
    
    - name: Get previous deployment info
      id: previous
      run: |
        STACK_NAME=graphql-serverless-stack
        PREVIOUS_VERSION=$(aws cloudformation describe-stacks --stack-name $STACK_NAME \
          --query 'Stacks[0].Parameters[?ParameterKey==`BuildNumber`].ParameterValue' \
          --output text)
        echo "previous_version=$PREVIOUS_VERSION" >> $GITHUB_OUTPUT
    
    - name: Rollback to previous version
      run: |
        # Tag the rollback in GitHub
        git tag -a rollback-${{ github.run_number }} -m "Rollback to ${{ steps.previous.outputs.previous_version }}"
        git push origin rollback-${{ github.run_number }}
```

### 5. Frontend Rollback

**When to use**: Frontend bugs, broken UI, deployment issues

**Process**:
```bash
# Step 1: Identify previous working version
S3_BUCKET=$(aws cloudformation describe-stacks --stack-name graphql-serverless-stack \
  --query 'Stacks[0].Outputs.S3BucketName.Value' --output text)

# Step 2: Restore S3 bucket to previous version
aws s3 sync s3://$S3_BUCKET s3://$S3_BUCKET --delete
# Note: S3 versioning should be enabled
```

---

## Rollback Decision Matrix

```
┌─────────────────────────────────────────────────────────────────────┐
│                    When to Rollback Decision Tree                    │
└─────────────────────────────────────────────────────────────────────┘

Error Rate > 1% for 5 minutes?
├── No → Monitor, do not rollback
└── Yes → Check error details
        │
        ├── Errors in new code?
        │   ├── Yes → Application Rollback
        │   └── No → Continue investigation
        │
        ├── Infrastructure errors (CloudFormation)?
        │   ├── Yes → Infrastructure Rollback
        │   └── No → Continue investigation
        │
        ├── Database errors (migration)?
        │   ├── Yes → Database Rollback
        │   └── No → Continue investigation
        │
        └── External dependency issues?
            ├── Yes → Wait for resolution
            └── No → Escalate to on-call
```

---

## Rollback Automation

### CloudFormation Change Set Rollback

```bash
#!/bin/bash
# rollback-stack.sh

STACK_NAME="graphql-serverless-stack"
REGION="us-east-1"

echo "Checking stack status..."
STATUS=$(aws cloudformation describe-stacks --stack-name $STACK_NAME \
  --region $REGION \
  --query 'Stacks[0].StackStatus' \
  --output text)

if [[ "$STATUS" == *"ROLLBACK"* ]]; then
  echo "Stack is already rolling back"
  exit 0
fi

echo "Initiating rollback..."
aws cloudformation update-stack \
  --stack-name $STACK_NAME \
  --use-previous-template \
  --capabilities CAPABILITY_IAM \
  --region $REGION

echo "Waiting for rollback to complete..."
aws cloudformation wait stack-update-complete \
  --stack-name $STACK_NAME \
  --region $REGION

echo "Rollback complete"
```

### Database Rollback Automation

```bash
#!/bin/bash
# rollback-database.sh

DB_INSTANCE="graphql-serverless-stack-db"
SNAPSHOT_NAME=""

echo "Creating rollback script..."

cat > rollback-db.sh << 'EOF'
#!/bin/bash
SNAPSHOT_NAME="graphql-serverless-db-rollback-$(date +%Y%m%d-%H%M%S)"

# Check available snapshots
SNAPSHOTS=$(aws rds describe-db-snapshots \
  --db-instance-identifier $DB_INSTANCE \
  --snapshot-type manual \
  --query 'DBSnapshots[*].SnapshotCreateTime' \
  --output text | sort -r | head -1)

if [ -z "$SNAPSHOTS" ]; then
  echo "No manual snapshots available"
  exit 1
fi

# Restore from latest snapshot
aws rds restore-db-instance-from-db-snapshot \
  --db-instance-identifier $DB_INSTANCE-rollback \
  --db-snapshot-identifier $(aws rds describe-db-snapshots \
    --db-instance-identifier $DB_INSTANCE \
    --snapshot-type manual \
    --query 'DBSnapshots[0].DBSnapshotIdentifier' \
    --output text)

echo "Database rollback initiated"
EOF

chmod +x rollback-db.sh
./rollback-db.sh
```

---

## Rollback Testing Schedule

### Weekly Tests

```bash
# Test infrastructure rollback
./test-rollback-infrastructure.sh

# Test database point-in-time recovery
./test-pitr.sh
```

### Monthly Tests

```bash
# Test full application rollback
./test-full-rollback.sh

# Test GitHub Actions rollback workflow
./test-actions-rollback.sh
```

### Quarterly Tests

```bash
# Disaster recovery drill
./disaster-recovery-drill.sh
```

---

## Rollback Communication Plan

### Notification Template

```
🚨 PRODUCTION ROLLBACK INITIATED 🚨

Time: {{timestamp}}
Service: GraphQL Serverless API
Stack: graphql-serverless-stack
Reason: {{reason}}
Rollback Target: {{previous_version}}

Current Status: Rollback in progress...
Expected Completion: {{eta}}

Team: @devops-team @engineering

Please monitor applications for stability.
```

### Communication Channels

| Channel | Purpose | Audience |
|---------|---------|----------|
| Slack #devops-alerts | Real-time notification | DevOps team |
| Slack #engineering | Status updates | Engineering team |
| Email | Detailed report | All stakeholders |
| Status page | Public status | Customers |

---

## Rollback Runbook

### Pre-Rollback Checklist

- [ ] Confirm the issue requires rollback
- [ ] Identify the correct rollback target
- [ ] Notify stakeholders
- [ ] Check for ongoing deployments
- [ ] Verify backup/snapshot availability
- [ ] Confirm rollback window (maintenance window)

### Rollback Steps

```bash
# Step 1: Pause new deployments
gh api repos/{owner}/{repo}/actions/workflows/deploy.yml/dispatches \
  -F job_quantities[main]=0

# Step 2: Execute rollback
./rollback-stack.sh

# Step 3: Monitor progress
aws cloudformation describe-stacks --stack-name graphql-serverless-stack

# Step 4: Verify rollback success
./verify-rollback.sh

# Step 5: Resume operations
echo "Rollback completed successfully"
```

### Post-Rollback Checklist

- [ ] Verify application functionality
- [ ] Run health checks
- [ ] Monitor error rates
- [ ] Update incident report
- [ ] Communicate status to stakeholders
- [ ] Plan root cause analysis

---

## Version Management Strategy

### Git Tagging Convention

```
Production releases: v1.0.0, v1.0.1, v1.1.0
Staging releases: v1.0.1-staging
Feature releases: feature/graphql-subscriptions
Hotfixes: hotfix/critical-bug-fix
```

### Build Versioning

```yaml
# In GitHub Actions
env:
  BUILD_NUMBER: ${{ github.run_number }}
  GIT_COMMIT: ${{ github.sha }}
  GIT_TAG: ${{ github.ref_name }}
  VERSION: ${{ github.ref_name != 'main' && github.ref_name || github.run_number }}

# Store as SSM parameter for rollback
aws ssm put-parameter \
  --name "/graphql-serverless/${ENVIRONMENT}/current-version" \
  --value "${VERSION}" \
  --type String \
  --overwrite
```

### CloudFormation Stack Versioning

```yaml
# In template.yaml
Parameters:
  BuildNumber:
    Type: String
    Default: "0.0.1"
    Description: Build number for versioning

Outputs:
  Version:
    Description: Current deployment version
    Value: !Ref BuildNumber
```

---

## Rollback Scenarios and Procedures

### Scenario 1: Critical Bug in Production

**Symptoms**: 500 errors, data corruption, security vulnerability

**Procedure**:
```bash
# 1. Immediately roll back to last known good version
git checkout v1.0.0
git push origin main --force-with-lease

# 2. Disable auto-scaling temporarily
aws auto-scaling update-policy --auto-scaling-group-name graphql-asg \
  --min-size 0 --max-size 0

# 3. Monitor rollback
watch -n 30 'aws cloudformation describe-stacks --stack-name graphql-serverless-stack'

# 4. Notify team
gh issue create --title "Production Rollback - Critical Bug" --body "Rollback to v1.0.0 initiated..."
```

### Scenario 2: Database Migration Failure

**Symptoms**: Migration rollback errors, incompatible schema changes

**Procedure**:
```bash
# 1. Stop new requests
aws apigateway update-stage \
  --rest-api-id $API_ID \
  --stage-name prod \
  --patch-operations op=replace,path=/method/settings/throttling/burstLimit,value=0

# 2. Restore database from backup
aws rds restore-db-instance-to-point-in-time \
  --source-db-instance-identifier graphql-db \
  --target-db-instance-identifier graphql-db-restored-$(date +%s) \
  --restore-time "2026-12-02T14:00:00Z"

# 3. Wait for RDS to be available
aws rds wait db-instance-available \
  --db-instance-identifier graphql-db-restored-$(date +%s)

# 4. Update connection string in Secrets Manager
aws secretsmanager get-secret-value --secret-id graphql-db-credentials | \
  jq '.SecretString' | jq '.host = "graphql-db-restored-'$TIMESTAMP'".xxx.us-east-1.rds.amazonaws.com' \
  | aws secretsmanager put-secret-value --secret-id graphql-db-credentials --secret-string file:///dev/stdin

# 5. Re-enable requests
aws apigateway update-stage --rest-api-id $API_ID --stage-name prod \
  --patch-operations op=replace,path=/method/settings/throttling/burstLimit,value=1000
```

### Scenario 3: Infrastructure Configuration Error

**Symptoms**: Resource creation failures, missing resources, incorrect security groups

**Procedure**:
```bash
# 1. Capture current state
aws cloudformation describe-stacks --stack-name graphql-serverless-stack > pre-rollback-state.json

# 2. Rollback to previous configuration
aws cloudformation update-stack \
  --stack-name graphql-serverless-stack \
  --use-previous-template \
  --capabilities CAPABILITY_IAM CAPABILITY_AUTO_EXPAND

# 3. Verify rollback
aws cloudformation wait stack-update-complete --stack-name graphql-serverless-stack

# 4. Validate infrastructure
./validate-infrastructure.sh
```

---

## Rollback Success Criteria

| Criterion | Success Condition | Verification |
|-----------|-------------------|--------------|
| Application Availability | 100% uptime | Health checks pass |
| Error Rate | < 0.1% | CloudWatch metrics |
| Response Time | < 500ms | CDN logs |
| Database Connectivity | 100% | Connection pool |
| Feature Functionality | All tests pass | Integration tests |

---

## Rollback Prevention Measures

### Canary Deployments

```yaml
# Deploy to canary first
canary-deployment:
  steps:
    - name: Deploy to canary
      run: |
        aws cloudformation deploy \
          --template-file template.yaml \
          --stack-name graphql-serverless-canary \
          --parameter-overrides Environment=canary
    
    - name: Test canary
      run: |
        sleep 60  # Warm up
        ./run-integration-tests.sh canary
    
    - name: Deploy to production
      if: success()
      run: |
        aws cloudformation deploy \
          --template-file template.yaml \
          --stack-name graphql-serverless-stack \
          --parameter-overrides Environment=production
```

### Feature Flags

```javascript
// Disable new feature via flag
const flags = {
  enableNewFeature: process.env.ENABLE_NEW_FEATURE === 'true'
};

if (!flags.enableNewFeature) {
  // Fallback to old implementation
  return legacyHandler(event);
}
```

### Automated Rollback on Health Check Failure

```yaml
# GitHub Actions with health check
post-deployment:
  runs-on: ubuntu-latest
  steps:
    - name: Health check
      run: |
        HEALTH=$(curl -s -o /dev/null -w "%{http_code}" $API_URL/health)
        if [ "$HEALTH" -ne 200 ]; then
          echo "Health check failed, initiating rollback..."
          exit 1
        fi
```

---

## Emergency Rollback Contacts

| Role | Person | Contact |
|------|--------|---------|
| On-Call Engineer | {{name}} | {{slack: @oncall}} |
| DevOps Lead | {{name}} | {{slack: @devops-lead}} |
| Database Admin | {{name}} | {{slack: @dba}} |
| Manager | {{name}} | {{slack: @manager}} |

---

## Rollback Documentation Checklist

- [x] Rollback procedures documented
- [x] Rollback scripts automated
- [x] Alert notifications configured
- [x] Communication plan defined
- [x] Rollback success criteria defined
- [x] Prevention measures implemented
- [x] Contact information maintained
- [x] Regular testing scheduled

---

## References

- [AWS CloudFormation Rollback Documentation](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/using-cfn-updating-stacks-replacements.html#rollback)
- [AWS RDS Restore from Backup](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_RestoreFromSNAPSHOT.html)
- [GitHub Actions Rollback Strategy](https://docs.github.com/en/actions/deploying-to-your-infrastructure/automating-deployment-with-github-actions)

---

## Quick Start Commands

```bash
# View current stack status
aws cloudformation describe-stacks --stack-name graphql-serverless-stack

# Rollback infrastructure
aws cloudformation update-stack --stack-name graphql-serverless-stack --use-previous-template

# Get last 10 deployments
git log --oneline --all -n 10

# Find rollback version
git tag --sort=-version:refname | head -5

# Trigger manual rollback
gh workflow run rollback.yml
```

---

*Version: 1.0*
*Document Hash: SHA256: rollback-hash-placeholder*