# Monitoring and Alerts with AWS CloudWatch

## Overview

This document details the monitoring setup for the GraphQL serverless architecture, including CloudWatch Logs, Metrics, Alarms, and Dashboards.

## CloudWatch Logs Configuration

### Log Groups

```
/aws/lambda/
├── graphql-serverless-stack-QueryFunction
├── graphql-serverless-stack-MutationFunction
├── graphql-serverless-stack-SubscriptionFunction
├── graphql-serverless-stack-AuthorizerFunction
└── graphql-serverless-stack-LogProcessor

/aws/ecs/
└── graphql-serverless-stack-graphql-service

aws/rds/
└── instance/graphql-serverless-stack-db
```

### Log Retention

| Log Group | Retention Period |
|-----------|-----------------|
| Lambda Functions | 30 days |
| ECS Tasks | 30 days |
| RDS | 30 days |
| API Gateway | 30 days |

### Log Streams

Lambda functions automatically create log streams with format:
```
{yyyy}/{MM}/{dd}/[{lambda_version}/{log_stream_name}]
```

---

## CloudWatch Metrics

### Lambda Metrics

| Metric | Description | Production Threshold |
|--------|-------------|----------------------|
| Invocations | Number of times function is invoked | N/A |
| Errors | Number of failed invocations | < 1% |
| Duration | Execution time | < 3000ms |
| Throttles | Number of throttled invocations | 0 |
| ConcurrentExecutions | Number of concurrent executions | < 80% of limit |
| IteratorAge | Age of iterator for async invocations | < 60s |

### RDS Metrics

| Metric | Description | Production Threshold |
|--------|-------------|----------------------|
| CPUUtilization | CPU usage percentage | < 80% |
| DatabaseConnections | Number of active connections | < 90% of max |
| FreeStorageSpace | Available storage (bytes) | > 1GB |
| ReadIOPS | Read operations per second | Variable |
| WriteIOPS | Write operations per second | Variable |
| BufferCacheHitRatio | Cache efficiency | > 95% |

### ECS Fargate Metrics

| Metric | Description | Production Threshold |
|--------|-------------|----------------------|
| CPUUtilization | CPU usage percentage | < 80% |
| MemoryUtilization | Memory usage percentage | < 80% |
| ServiceDesiredCount | Desired task count | N/A |
| ServiceRunningCount | Running task count | = Desired |

### API Gateway Metrics

| Metric | Description | Production Threshold |
|--------|-------------|----------------------|
| Count | Number of API requests | Variable |
| 4xxError | Client errors | < 1% |
| 5xxError | Server errors | < 0.1% |
| Latency | Request latency | < 1000ms |

---

## CloudWatch Alarms

### Alarm Definitions

```json
[
  {
    "AlarmName": "graphql-lambda-errors",
    "AlarmDescription": "Lambda error rate exceeds 1%",
    "MetricName": "Errors",
    "Namespace": "AWS/Lambda",
    "Statistic": "Sum",
    "Period": 300,
    "EvaluationPeriods": 1,
    "Threshold": 1,
    "ComparisonOperator": "GreaterThanThreshold",
    "TreatMissingData": "notBreaching",
    "ActionsEnabled": true,
    "AlarmActions": [
      "arn:aws:sns:us-east-1:123456789012:graphql-alerts"
    ]
  },
  {
    "AlarmName": "graphql-rds-cpu",
    "AlarmDescription": "RDS CPU exceeds 80%",
    "MetricName": "CPUUtilization",
    "Namespace": "AWS/RDS",
    "Statistic": "Average",
    "Period": 300,
    "EvaluationPeriods": 5,
    "Threshold": 80,
    "ComparisonOperator": "GreaterThanThreshold",
    "TreatMissingData": "notBreaching",
    "ActionsEnabled": true,
    "AlarmActions": [
      "arn:aws:sns:us-east-1:123456789012:graphql-alerts"
    ]
  },
  {
    "AlarmName": "graphql-high-latency",
    "AlarmDescription": "Lambda duration exceeds 5 seconds",
    "MetricName": "Duration",
    "Namespace": "AWS/Lambda",
    "Statistic": "Average",
    "Period": 300,
    "EvaluationPeriods": 3,
    "Threshold": 5000,
    "ComparisonOperator": "GreaterThanThreshold",
    "TreatMissingData": "notBreaching",
    "ActionsEnabled": true,
    "AlarmActions": [
      "arn:aws:sns:us-east-1:123456789012:graphql-alerts"
    ]
  },
  {
    "AlarmName": "graphql-rds-connections",
    "AlarmDescription": "RDS connections exceed 90% of max",
    "MetricName": "DatabaseConnections",
    "Namespace": "AWS/RDS",
    "Statistic": "Average",
    "Period": 300,
    "EvaluationPeriods": 5,
    "Threshold": 90,
    "ComparisonOperator": "GreaterThanThreshold",
    "TreatMissingData": "notBreaching",
    "ActionsEnabled": true,
    "AlarmActions": [
      "arn:aws:sns:us-east-1:123456789012:graphql-alerts"
    ]
  },
  {
    "AlarmName": "graphql-api-5xx-errors",
    "AlarmDescription": "API Gateway 5xx errors exceed 0.1%",
    "MetricName": "5xxError",
    "Namespace": "AWS/ApiGateway",
    "Statistic": "Sum",
    "Period": 300,
    "EvaluationPeriods": 1,
    "Threshold": 1,
    "ComparisonOperator": "GreaterThanThreshold",
    "TreatMissingData": "notBreaching",
    "ActionsEnabled": true,
    "AlarmActions": [
      "arn:aws:sns:us-east-1:123456789012:graphql-alerts"
    ]
  }
]
```

---

## CloudWatch Dashboards

### Main Dashboard

```json
{
  "widgets": [
    {
      "type": "metric",
      "x": 0,
      "y": 0,
      "width": 12,
      "height": 6,
      "properties": {
        "metrics": [
          ["AWS/Lambda", "Invocations", "FunctionName", "graphql-serverless-stack-QueryFunction"],
          ["AWS/Lambda", "Errors", "FunctionName", "graphql-serverless-stack-QueryFunction"],
          ["AWS/Lambda", "Duration", "FunctionName", "graphql-serverless-stack-QueryFunction"]
        ],
        "view": "timeSeries",
        "title": "Lambda Functions - Overview",
        "region": "us-east-1"
      }
    },
    {
      "type": "metric",
      "x": 12,
      "y": 0,
      "width": 12,
      "height": 6,
      "properties": {
        "metrics": [
          ["AWS/RDS", "CPUUtilization", "DBInstanceIdentifier", "graphql-serverless-stack-db"],
          ["AWS/RDS", "FreeStorageSpace", "DBInstanceIdentifier", "graphql-serverless-stack-db"],
          ["AWS/RDS", "DatabaseConnections", "DBInstanceIdentifier", "graphql-serverless-stack-db"]
        ],
        "view": "timeSeries",
        "title": "RDS Database - Overview",
        "region": "us-east-1"
      }
    },
    {
      "type": "metric",
      "x": 0,
      "y": 6,
      "width": 12,
      "height": 6,
      "properties": {
        "metrics": [
          ["AWS/ApiGateway", "Count", "ApiName", "graphql-serverless-stack-graphql-api"],
          ["AWS/ApiGateway", "4xxError", "ApiName", "graphql-serverless-stack-graphql-api"],
          ["AWS/ApiGateway", "5xxError", "ApiName", "graphql-serverless-stack-graphql-api"],
          ["AWS/ApiGateway", "Latency", "ApiName", "graphql-serverless-stack-graphql-api"]
        ],
        "view": "timeSeries",
        "title": "API Gateway - Metrics",
        "region": "us-east-1"
      }
    },
    {
      "type": "alarm",
      "x": 12,
      "y": 6,
      "width": 12,
      "height": 6,
      "properties": {
        "title": "Active Alarms",
        "alarms": [
          "graphql-lambda-errors",
          "graphql-rds-cpu",
          "graphql-high-latency",
          "graphql-rds-connections",
          "graphql-api-5xx-errors"
        ]
      }
    }
  ]
}
```

---

## X-Ray Tracing

### Enable X-Ray for Lambda

```bash
# Add to Lambda environment
AWS_XRAY_DAEMON_ADDRESS=127.0.0.1:2000
AWS_XRAY_MISSING_PACKET_BEHAVIOR=RUNTIME_ERROR
```

### X-Ray Subsegments

```javascript
// Example X-Ray tracing in Lambda
const AWSXRay = require('aws-xray-sdk');

exports.handler = async (event) => {
  const segment = AWSXRay.getSegment();
  
  // Add database call subsegment
  const dbSubsegment = segment.addNewSubsegment('database-query');
  try {
    const result = await executeQuery(event.query, event.variables);
    dbSubsegment.addAnnotation('rowCount', result.rows.length);
    return result;
  } catch (error) {
    dbSubsegment.addError(error);
    throw error;
  } finally {
    dbSubsegment.close();
  }
};
```

### X-Ray Service Map

```
                ┌─────────────────┐
                │   API Gateway   │
                │  (HTTP API)     │
                └───────┬─────────┘
                        │
        ┌───────────────┼───────────────┐
        ▼               ▼               ▼
┌───────────────┐ ┌───────────────┐ ┌───────────────┐
│  QueryFunc    │ │ MutationFunc  │ │  AuthFunc     │
└───────┬───────┘ └───────┬───────┘ └───────┬───────┘
        │                 │                 │
        └─────────┬───────┴─────────┬───────┘
                  ▼                 ▼
            ┌───────────┐     ┌───────────┐
            │   RDS     │     │ Secrets   │
            │  (PostgreSQL)  │  Manager   │
            └───────────┘     └───────────┘
```

---

## Custom Metrics

### Application-Level Metrics

```javascript
// Custom CloudWatch metrics from Lambda
const cloudwatch = new CloudWatchClient({ region: 'us-east-1' });

async function putCustomMetric(metricName, value, dimensions = []) {
  const command = new PutMetricDataCommand({
    Namespace: 'GraphQL/Serverless',
    MetricData: [{
      MetricName: metricName,
      Value: value,
      Unit: 'Count',
      Dimensions: dimensions
    }]
  });
  
  await cloudwatch.send(command);
}

// Usage examples
await putCustomMetric('ActiveUsers', userCount, [{ Name: 'Environment', Value: 'prod' }]);
await putCustomMetric('QueryDuration', durationMs, [{ Name: 'Operation', Value: 'getUser' }]);
```

### Custom Metrics to Track

| Metric Name | Description | Dimensions |
|-------------|-------------|------------|
| ActiveUsers | Number of logged-in users | Environment |
| QueryDuration | Average query execution time | Operation |
| MutationCount | Number of mutations per minute | Type |
| CacheHitRate | GraphQL cache efficiency | Cache |
| ErrorCount | Application errors | Type, Error |

---

## Setting Up Monitoring (Terraform)

```hcl
# CloudWatch Dashboard
resource "aws_cloudwatch_dashboard" "graphql" {
  dashboard_name = "graphql-monitoring"
  dashboard_body = file("dashboard.json")
}

# CloudWatch Alarms
resource "aws_cloudwatch_metric_alarm" "lambda_errors" {
  alarm_name          = "graphql-lambda-errors"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = "1"
  metric_name         = "Errors"
  namespace           = "AWS/Lambda"
  period              = "300"
  statistic           = "Sum"
  threshold           = "1"
  alarm_description   = "Lambda error rate exceeds 1%"
  alarm_actions       = [aws_sns_topic.alerts.arn]
  
  dimensions = {
    FunctionName = aws_lambda_function.query.function_name
  }
}

# SNS Topic for Alerts
resource "aws_sns_topic" "alerts" {
  name = "graphql-alerts"
}

resource "aws_sns_topic_subscription" "alerts_email" {
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = "devops@company.com"
}
```

---

## Log Analysis Examples

### Filter Lambda Errors

```bash
# View recent Lambda errors
aws logs filter-log-events \
  --log-group-name /aws/lambda/graphql-serverless-stack-QueryFunction \
  --filter-pattern "?ERROR?" \
  --start-time $(($(date +%s) - 3600)) \
  --output text
```

### Analyze API Gateway Logs

```bash
# Query for 5xx errors
aws logs start-query \
  --log-group-name /aws/apigateway/graphql-serverless-stack-graphql-api \
  --start-time $(($(date +%s) - 86400)) \
  --end-time $(date +%s) \
  --query-string "fields @timestamp, @message | filter @message like /5[0-9][0-9]/ | sort @timestamp desc | limit 100"
```

### CloudWatch Logs Insights Query

```
# Query duration analysis
fields @timestamp, @duration, @message
| filter @message like /Execution/
| stats avg(@duration) as avgDuration, count(*) as requestCount by bin(5m)
| sort @timestamp desc
```

---

## Testing Monitoring

### Simulate High Load

```bash
# Generate load to test CloudWatch metrics
for i in {1..100}; do
  curl -X POST $API_URL \
    -H "Content-Type: application/json" \
    -d '{"query": "{ __typename }"}' > /dev/null 2>&1 &
done
wait

# Check metrics
aws cloudwatch get-metric-statistics \
  --namespace AWS/Lambda \
  --metric-name Invocations \
  --dimensions Name=FunctionName,Value=graphql-serverless-stack-QueryFunction \
  --start-time $(date -u -d '5 minutes ago' '+%Y-%m-%dT%H:%M:%SZ') \
  --end-time $(date -u '+%Y-%m-%dT%H:%M:%SZ') \
  --period 300 \
  --statistics Sum
```

### Test Alarm Triggers

```bash
# Force an error condition
aws lambda invoke \
  --function-name graphql-serverless-stack-QueryFunction \
  --payload '{"query": "INVALID QUERY"}' \
  /tmp/response.json
  
# Wait for alarm to trigger
sleep 300

# Check alarm state
aws cloudwatch describe-alarms \
  --alarm-names graphql-lambda-errors \
  --query 'MetricAlarms[0].StateValue' \
  --output text
```

---

## Monitoring Checklist

| Item | Status | Notes |
|------|--------|-------|
| Lambda log groups configured | ☐ | Check retention settings |
| CloudWatch dashboards created | ☐ | Import dashboard.json |
| Alarms configured for all metrics | ☐ | Review threshold values |
| SNS topics for alerts created | ☐ | Test notification delivery |
| X-Ray tracing enabled | ☐ | Verify tracing works |
| Custom metrics defined | ☐ | Add business metrics |
| Log insights queries saved | ☐ | Create reusable queries |
| Dashboard sharing configured | ☐ | Set appropriate permissions |
| Cost monitoring enabled | ☐ | Set budget alerts |
| Log export configured | ☐ | Archive to S3 if needed |

---

## Best Practices

### 1. Alert on Symptoms, Not Causes

```yaml
# Good: Alert on symptoms
- name: HighErrorRate
  metric: Errors
  threshold: > 5% of Invocations

# Bad: Alert on causes
- name: LambdaTimeout
  metric: Duration
  threshold: > 29s  # Too specific, hard to distinguish from other issues
```

### 2. Use Appropriate Periods and Thresholds

- Use periods that match your SLA requirements
- Set thresholds with appropriate hysteresis
- Consider seasonal variations

### 3. Separate Alarms by Service

```
Frontend Alarms → SNS Topic: frontend-alerts
Backend Alarms → SNS Topic: backend-alerts
Database Alarms → SNS Topic: db-alerts
```

### 4. Create Composite Alarms

```json
{
  "AlarmName": "Service-Degraded",
  "AlarmDescription": "Service is degraded if either Lambda or RDS issues",
  "AlarmRule": "ALARM(graphql-lambda-errors) OR ALARM(graphql-rds-cpu)",
  "ActionsEnabled": true
}
```

### 5. Set Up Escalation Policies

```yaml
# Level 1: Page on-call
# Level 2: Page team lead
# Level 3: Page entire team

AlarmActions:
  - arn:aws:sns:us-east-1:123456789012:on-call
  - arn:aws:sns:us-east-1:123456789012:team-leads
  - arn:aws:sns:us-east-1:123456789012:engineering-team
```

---

## Cost Optimization

### CloudWatch Pricing Factors

1. **Log ingestion**: $0.50 per GB
2. **Log storage**: $0.03 per GB per month
3. **Custom metrics**: $0.30 per metric per month (first 10,000)
4. **Alarms**: $0.10 per alarm per month

### Cost Optimization Tips

| Strategy | Savings |
|----------|---------|
| Set appropriate log retention | Up to 70% storage savings |
| Use metric math instead of more metrics | Eliminate redundant metrics |
| Aggregate logs before analysis | Reduce ingestion costs |
| Use log filters sparingly | Minimize expensive queries |

---

## References

- [CloudWatch Metrics Best Practices](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Metrics_Best_Practices.html)
- [CloudWatch Logs Insights](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/CW_Lines.html)
- [AWS X-Ray Best Practices](https://docs.aws.amazon.com/xray/latest/devguide/xray-concepts.html)

---

*Version: 1.0*
*Document Hash: SHA256: monitoring-hash-placeholder*