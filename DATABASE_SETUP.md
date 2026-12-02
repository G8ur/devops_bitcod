# Database Setup and Security Best Practices

## Database Selection

### PostgreSQL vs MySQL

| Feature | PostgreSQL | MySQL |
|---------|------------|-------|
| JSON Support | Native (jsonb) | JSON |
| Full-text Search | Built-in (tsvector) | Plugin-based |
| Window Functions | Full support | Limited |
| Custom Types | Yes | Limited |
| ACID Compliance | Full | Full |
| **Recommendation** | **PostgreSQL 15.7** | - |

### Why PostgreSQL 15.7?

1. **Performance**: Improved parallel query execution
2. **Security**: Enhanced SSL/TLS support
3. **Scalability**: Better handling of concurrent connections
4. **JSON Support**: Native jsonb type for flexible schemas
5. **Extensions**: PostGIS, pg_partman, pgcrypto

---

## Database Provisioning

### RDS Instance Configuration

```yaml
# CloudFormation RDS Configuration
DBInstance:
  Type: AWS::RDS::DBInstance
  Properties:
    DBInstanceIdentifier: !Sub "${AWS::StackName}-db"
    DBInstanceClass: db.t4g.micro  # Development
    # db.t4g.small  # Production
    Engine: postgres
    EngineVersion: "15.7"
    MasterUsername: admin_admin
    MasterUserPassword: !ImportValue !Sub "${AWS::StackName}-DBPassword"
    DBName: graphql_db
    AllocatedStorage: 20
    MaxAllocatedStorage: 100
    StorageType: gp3
    StorageEncrypted: true
    PubliclyAccessible: false
    VPCSecurityGroups:
      - !Ref RDSSecurityGroup
    DBSubnetGroupName: !Ref DBSubnetGroup
    EnableIAMDatabaseAuthentication: true
    BackupRetentionPeriod: 7
    DeleteAutomatedBackups: true
    PreferredBackupWindow: "03:00-04:00"
    PreferredMaintenanceWindow: "sun:04:00-sun:05:00"
    MultiAZ: !If [IsProduction, true, false]
    EnablePerformanceInsights: true
    PerformanceInsightsRetentionPeriod: 7
```

### Instance Sizing Recommendations

| Environment | Instance Class | Storage | Notes |
|-------------|----------------|---------|-------|
| Development | db.t4g.micro | 20 GB GP3 | Single AZ, no Multi-AZ |
| Testing | db.t4g.small | 50 GB GP3 | Single AZ |
| Staging | db.t4g.medium | 100 GB GP3 | Single AZ |
| Production | db.t4g.small | 100 GB GP3 | Multi-AZ enabled |

### Storage Configuration

```sql
-- RDS storage settings
-- GP3: 20 GB baseline, up to 100 GB
-- IOPS: 3000 baseline, configurable up to 16000
-- Throughput: 125 MB/s baseline

-- For production, consider:
ALTER TABLE users SET (fillfactor = 90);
ALTER TABLE posts SET (fillfactor = 90);
```

---

## Network Security Configuration

### VPC Setup

```
VPC: 10.0.0.0/16
├── Availability Zone A (us-east-1a)
│   ├── Public Subnet 1: 10.0.1.0/24 (NAT Gateway)
│   ├── Private Subnet 1: 10.0.101.0/24 (RDS)
│   └── Private Subnet 2: 10.0.102.0/24 (ECS)
├── Availability Zone B (us-east-1b)
│   ├── Public Subnet 2: 10.0.2.0/24 (NAT Gateway)
│   ├── Private Subnet 1: 10.0.103.0/24 (RDS)
│   └── Private Subnet 2: 10.0.104.0/24 (ECS)
└── Internet Gateway
    └── NAT Gateway (one per AZ for redundancy)
```

### Security Group Rules

#### RDS Security Group (sg-rds-xxxx)

```
Inbound Rules:
┌─────────────────────────────────────────────────────────────────────┐
│ Type      | Protocol | Port | Source                   | Description │
├─────────────────────────────────────────────────────────────────────┤
│ PostgreSQL| TCP      | 5432 | Lambda Security Group    | Lambda RDS  │
│ PostgreSQL| TCP      | 5432 | ECS Task Security Group  | ECS RDS     │
└─────────────────────────────────────────────────────────────────────┘

Outbound Rules:
┌─────────────────────────────────────────────────────────────────────┐
│ Type      | Protocol | Port | Destination              | Description │
├─────────────────────────────────────────────────────────────────────┤
│ All       | All      | All  | 0.0.0.0/0                | RDS default │
└─────────────────────────────────────────────────────────────────────┘
```

#### Lambda Security Group (if VPC-enabled)

```
Inbound Rules:
┌─────────────────────────────────────────────────────────────────────┐
│ Type      | Protocol | Port | Source                   | Description │
├─────────────────────────────────────────────────────────────────────┤
│ All       | All      | All  | VPC CIDR 10.0.0.0/16     | VPC access  │
└─────────────────────────────────────────────────────────────────────┘

Outbound Rules:
┌─────────────────────────────────────────────────────────────────────┐
│ Type      | Protocol | Port | Destination              | Description │
├─────────────────────────────────────────────────────────────────────┤
│ HTTPS     | TCP      | 443  | 0.0.0.0/0                | Secrets Mgr │
│ PostgreSQL| TCP      | 5432 | RDS Security Group       | RDS access  │
│ All       | All      | All  | 0.0.0.0/0                | DNS, NTP    │
└─────────────────────────────────────────────────────────────────────┘
```

### Subnet Group Configuration

```sql
-- Create DB subnet group in CloudFormation
DBSubnetGroup:
  Type: AWS::RDS::DBSubnetGroup
  Properties:
    DBSubnetGroupDescription: !Sub "${AWS::StackName} DB Subnet Group"
    DBSubnetGroupIdentifier: !Sub "${AWS::StackName}-db-subnet-group"
    SubnetIds: !If [CreateNewVPC, !Ref PublicSubnets, !Ref SubnetIds]
    Tags:
      - Key: Name
        Value: !Sub "${AWS::StackName}-db-subnet-group"
```

---

## Database Initialization

### Initialization SQL Script

```sql
-- Initialize database schema
-- Run: psql -h <endpoint> -U admin -d graphql_db -f init.sql

-- Create extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Create users table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255),
    password_hash VARCHAR(255),
    role VARCHAR(50) DEFAULT 'user' CHECK (role IN ('user', 'admin', 'moderator')),
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create posts table
CREATE TABLE IF NOT EXISTS posts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    content TEXT,
    author_id UUID REFERENCES users(id) ON DELETE CASCADE,
    category VARCHAR(100),
    published BOOLEAN DEFAULT false,
    views INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create subscriptions table
CREATE TABLE IF NOT EXISTS subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    topic VARCHAR(255) NOT NULL,
    connection_id VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP WITH TIME ZONE
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_posts_author ON posts(author_id);
CREATE INDEX IF NOT EXISTS idx_posts_category ON posts(category);
CREATE INDEX IF NOT EXISTS idx_posts_published ON posts(published);
CREATE INDEX IF NOT EXISTS idx_posts_created_at ON posts(created_at DESC);

-- Create triggers for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_users_updated_at BEFORE UPDATE
    ON users FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

CREATE TRIGGER update_posts_updated_at BEFORE UPDATE
    ON posts FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

-- Create views for common queries
CREATE OR REPLACE VIEW user_post_counts AS
SELECT 
    u.id as user_id,
    u.email,
    COUNT(p.id) as post_count,
    MAX(p.created_at) as last_post_created
FROM users u
LEFT JOIN posts p ON u.id = p.author_id
GROUP BY u.id, u.email;

-- Grant permissions
GRANT CONNECT ON DATABASE graphql_db TO graphql_user;
GRANT USAGE ON SCHEMA public TO graphql_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO graphql_user;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO graphql_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO graphql_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO graphql_user;
```

### Sample Data Initialization

```sql
-- Insert sample users
INSERT INTO users (id, email, name, role, status) VALUES
    ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'admin@example.com', 'Admin User', 'admin', 'active'),
    ('b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a12', 'user1@example.com', 'User One', 'user', 'active'),
    ('c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a13', 'user2@example.com', 'User Two', 'user', 'active');

-- Insert sample posts
INSERT INTO posts (id, title, content, author_id, category, published) VALUES
    ('d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a14', 'Welcome to GraphQL', 'Getting started with GraphQL...', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'tutorial', true),
    ('e0eebc99-9c0b-4ef8-bb6d-6bb9bd380a15', 'Serverless Architecture', 'Building serverless apps...', 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a12', 'architecture', true),
    ('f0eebc99-9c0b-4ef8-bb6d-6bb9bd380a16', 'Draft Post', 'This is a draft...', 'c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a13', 'draft', false);
```

---

## Database Connection Management

### Connection Pool Configuration

```javascript
// Example Lambda RDS connection using Data API
const { RDSClient, ExecuteStatementCommand } = require('@aws-sdk/client-rds');

const client = new RDSClient({ region: 'us-east-1' });

async function executeQuery(secret, sql, parameters = []) {
  const command = new ExecuteStatementCommand({
    resourceArn: secret.db_arn,
    secretArn: secret.secret_arn,
    database: secret.dbname,
    sql: sql,
    parameters: parameters.map(p => ({
      name: p.name,
      value: { stringValue: String(p.value) }
    }))
  });

  try {
    const response = await client.send(command);
    return JSON.parse(response.records.map(r => 
      Object.fromEntries(
        Object.entries(r[0]).map(([k, v]) => [k, v.stringValue])
      )
    )[0]);
  } catch (error) {
    console.error('Query execution failed:', error);
    throw error;
  }
}
```

### Connection Pooling Best Practices

1. **Lambda Functions**: Use RDS Data API for serverless
2. **ECS Tasks**: Use connection pool (pg-pool)
3. **Max Connections**: 5000 for PostgreSQL (t4g.micro)
4. **Connection Timeout**: 30 seconds
5. **Idle Timeout**: 10 minutes

```sql
-- Check connection count
SELECT 
    datname as database,
    count(*) as connections,
    (SELECT setting::int FROM pg_settings WHERE name='max_connections') as max_connections
FROM pg_stat_activity 
WHERE datname = 'graphql_db'
GROUP BY datname;
```

---

## Backup and Recovery

### Automated Backups

```yaml
# CloudFormation backup settings
DBInstance:
  Properties:
    BackupRetentionPeriod: 7
    PreferredBackupWindow: "03:00-04:00"  # UTC
    PreferredMaintenanceWindow: "sun:04:00-sun:05:00"
    CopyTagsToSnapshot: true
```

### Point-in-Time Recovery (PITR)

```bash
# Restore to specific point in time
aws rds restore-db-instance-to-point-in-time \
  --source-db-instance-identifier graphql-serverless-stack-db \
  --target-db-instance-identifier graphql-serverless-stack-db-restored \
  --restore-time "2026-12-02T14:00:00Z" \
  --use-latest-restorable-time false
```

### Snapshots

```bash
# Create manual snapshot
aws rds create-db-snapshot \
  --db-snapshot-identifier graphql-serverless-stack-db-manual-$(date +%Y%m%d) \
  --db-instance-identifier graphql-serverless-stack-db

# Restore from snapshot
aws rds restore-db-instance-from-db-snapshot \
  --db-instance-identifier graphql-serverless-stack-db-restored \
  --db-snapshot-identifier graphql-serverless-stack-db-manual-20261202
```

### Backup Retention Policy

| Backup Type | Retention Period | Notes |
|-------------|------------------|-------|
| Automated Backups | 7-35 days | Configurable |
| Manual Snapshots | Until deleted | Keep for 30 days in production |
| Daily Snapshots | 30 days | CI/CD created |
| Monthly Snapshots | 12 months | Compliance |

---

## Performance Optimization

### Query Optimization

```sql
-- Analyze query performance
EXPLAIN ANALYZE
SELECT u.email, COUNT(p.id) as post_count
FROM users u
LEFT JOIN posts p ON u.id = p.author_id
WHERE u.status = 'active'
GROUP BY u.id, u.email
ORDER BY post_count DESC
LIMIT 10;

-- Create composite index for common query
CREATE INDEX idx_users_status_email ON users(status, email);
```

### Table Statistics

```sql
-- Update table statistics
ANALYZE users;
ANALYZE posts;

-- Check table sizes
SELECT 
    schemaname,
    tablename,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) as total_size,
    pg_size_pretty(pg_relation_size(schemaname||'.'||tablename)) as table_size,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename) - pg_relation_size(schemaname||'.'||tablename)) as index_size
FROM pg_tables 
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;
```

### Connection Management Queries

```sql
-- Kill idle connections (if needed)
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE datname = 'graphql_db'
AND state = 'idle'
AND state_change < NOW() - INTERVAL '10 minutes';

-- Check long-running queries
SELECT 
    pid,
    now() - pg_stat_activity.query_start AS duration,
    query,
    state
FROM pg_stat_activity
WHERE (now() - pg_stat_activity.query_start) > interval '5 minutes';
```

---

## Security Best Practices

### SSL/TLS Configuration

```sql
-- Verify SSL is enforced
SHOW ssl;

-- Configure RDS to require SSL
-- In AWS Console or via parameter group:
-- rds.force_ssl = 1
```

### IAM Database Authentication

```bash
# Enable IAM authentication
aws rds modify-db-instance \
  --db-instance-identifier graphql-serverless-stack-db \
  --enable-iam-database-authentication \
  --apply-immediately

# Generate auth token
AUTH_TOKEN=$(aws rds generate-db-auth-token \
  --hostname graphql-serverless-stack-db.xxx.us-east-1.rds.amazonaws.com \
  --port 5432 \
  --username graphql_user)

# Connect using token
psql "host=graphql-serverless-stack-db.xxx.us-east-1.rds.amazonaws.com port=5432 dbname=graphql_db user=graphql_user sslmode=require" \
  --password=$AUTH_TOKEN
```

### Password Management

```bash
# Rotate master password
aws rds modify-db-instance \
  --db-instance-identifier graphql-serverless-stack-db \
  --master-user-password NEW_PASSWORD \
  --apply-immediately

# Rotate RDS credentials secret
aws secretsmanager rotate-secret \
  --secret-id graphql-serverless/db-credentials \
  --rotation-lambda-arn arn:aws:lambda:us-east-1:123456789012:function:SecretRotation
```

### Audit Logging

```sql
-- Enable logging
-- In parameter group:
-- log_destination = 'stderr'
-- logging_collector = 'on'
-- log_statement = 'all'
-- log_min_duration_statement = '1000'  -- Log slow queries > 1s

-- Check logs via CloudWatch
aws logs filter-log-events \
  --log-group-name /aws/rds/instance/graphql-serverless-stack-db \
  --filter-pattern "ERROR|FATAL|WARNING"
```

### Database Hardening

```sql
-- Remove unnecessary extensions
-- DROP EXTENSION IF EXISTS pg_stat_statements;  -- Only if not needed

-- Revoke unnecessary privileges
REVOKE ALL ON SCHEMA public FROM PUBLIC;

-- Set secure parameters
ALTER SYSTEM SET password_encryption = ' scram-sha-256';
ALTER SYSTEM SET log_connections = on;
ALTER SYSTEM SET log_disconnections = on;
ALTER SYSTEM SET log_statement = 'ddl';  -- Log DDL statements

-- Apply changes
SELECT pg_reload_conf();
```

---

## Monitoring Queries

### Database Health Checks

```sql
-- Check connection count
SELECT 
    datname as database,
    count(*) as connections,
    (SELECT setting::int FROM pg_settings WHERE name='max_connections') as max_connections,
    round(100.0 * count(*) / (SELECT setting::int FROM pg_settings WHERE name='max_connections'), 2) as percent_used
FROM pg_stat_activity 
WHERE datname = 'graphql_db'
GROUP BY datname;

-- Check table bloat
SELECT 
    schemaname,
    tablename,
    round(page_counts * 8192 / 1024 / 1024, 2) as table_mb,
    round(bloat_rows * 8192 / 1024 / 1024, 2) as bloat_mb,
    round(bloat_pct, 2) as bloat_pct
FROM (
    SELECT
        schemaname,
        tablename,
        pg_relation_size(schemaname||'.'||tablename) as table_size,
        pg_total_relation_size(schemaname||'.'||tablename) as total_size,
        CASE WHEN otta=0 THEN 0.0 ELSE (bs*tblpages-otta)/otta END as bloat_rows,
        CASE WHEN otta=0 THEN 0.0 ELSE (bs*toastpages-otta)/otta END as toast_bloat,
        CASE WHEN otta=0 THEN '' ELSE otta::text END as type
    FROM (
        SELECT
            schemaname,
            tablename,
            (datawidth + (header + 4)) as attfmtw,
            MAX(coalesce(null_frac, 0)) AS null_frac,
            MAX(avg_width) AS avg_width,
            MAX(coalesce(null_frac, 0) * avg_width) AS null_width,
            MAX((datawidth + header + 4)::numeric) AS otta
        FROM (
            SELECT
                schemaname,
                tablename,
                attname,
               ttypname,
                width_algorithm() as width_algorithm,
                1 as null_frac,
                avg_width
            FROM pg_stats
        ) AS foo
        GROUP BY 1, 2, 3, 4, 5
    ) AS rs
    JOIN pg_class ON pg_class.relname = rs.tablename
) AS foo
WHERE bloat_pct > 10
ORDER BY bloat_pct DESC;
```

---

## Database Migration Strategy

### Migration Script Example

```javascript
// migrations/001_initial_schema.js
module.exports = {
  up: `
    CREATE TABLE users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email VARCHAR(255) UNIQUE NOT NULL,
      name VARCHAR(255),
      password_hash VARCHAR(255),
      role VARCHAR(50) DEFAULT 'user',
      status VARCHAR(20) DEFAULT 'active',
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
    
    CREATE INDEX idx_users_email ON users(email);
  `,
  
  down: `
    DROP TABLE IF EXISTS users;
    DROP INDEX IF EXISTS idx_users_email;
  `
};
```

### Running Migrations

```bash
# Using a migration tool (example with node-migrate)
npx migrate up

# Or using Prisma
npx prisma migrate dev --name init

# Rollback migration
npx migrate down
```

---

## References

- [AWS RDS User Guide](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_GettingStarted.html)
- [PostgreSQL Documentation](https://www.postgresql.org/docs/)
- [RDS Security Best Practices](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_Security.html)
- [IAM Database Authentication](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/UsingWithRDS.IAMDBAuth.html)

---

## Quick Reference Cheat Sheet

```bash
# Connect to RDS
psql -h $ENDPOINT -U $USERNAME -d $DATABASE

# Check connections
SELECT count(*) FROM pg_stat_activity;

# Check slow queries
SELECT query, mean_time FROM pg_stat_statements ORDER BY mean_time DESC;

# Refresh statistics
ANALYZE;

# Backup database
pg_dump -h $ENDPOINT -U $USERNAME $DATABASE > backup.sql

# Restore database
psql -h $ENDPOINT -U $USERNAME $DATABASE < backup.sql

# Check storage
SELECT pg_size_pretty(pg_database_size('graphql_db'));
```

---

*Version: 1.0*
*Document Hash: SHA256: db-setup-hash-placeholder*