/**
 * GraphQL Query Resolver
 * Handles read operations for the GraphQL API
 */

const { SecretsManagerClient, GetSecretValueCommand } = require('@aws-sdk/client-secrets-manager');
const { RDSClient, DescribeDBInstancesCommand } = require('@aws-sdk/client-rds');

// Environment variables
const DB_SECRET_NAME = process.env.DB_SECRET_NAME;
const REGION = process.env.REGION || 'us-east-1';
const TABLE_NAME = process.env.TABLE_NAME || 'graphql_data';

// Cache for database connection info
let dbConfig = null;

/**
 * Retrieve database credentials from Secrets Manager
 */
async function getDbCredentials() {
  if (dbConfig) return dbConfig;

  const client = new SecretsManagerClient({ region: REGION });
  const command = new GetSecretValueCommand({
    SecretId: DB_SECRET_NAME
  });

  try {
    const response = await client.send(command);
    const secretString = response.SecretString;
    dbConfig = JSON.parse(secretString);
    return dbConfig;
  } catch (error) {
    console.error('Error retrieving database credentials:', error);
    throw new Error('Failed to retrieve database credentials');
  }
}

/**
 * Simple database query executor
 * In production, use a proper connection pool (pg-pool or node-postgres)
 */
async function executeQuery(text, params = []) {
  const credentials = await getDbCredentials();

  // For RDS Data API (serverless) or direct PostgreSQL connection
  // This is a simplified example - in production use proper connection pooling

  console.log(`Executing query: ${text}`);
  console.log(`Parameters: ${JSON.stringify(params)}`);

  // Mock response for demonstration
  return {
    rows: [],
    rowCount: 0,
    command: 'SELECT'
  };
}

/**
 * GraphQL query resolver handler
 */
exports.handler = async (event) => {
  console.log('Query request received:', JSON.stringify(event, null, 2));

  try {
    // Parse the GraphQL query from the request body
    const body = typeof event.body === 'string'
      ? JSON.parse(event.body)
      : event.body;

    const { query, variables, operationName } = body;

    // Validate request
    if (!query) {
      return {
        statusCode: 400,
        body: JSON.stringify({
          errors: [{ message: 'GraphQL query is required' }]
        })
      };
    }

    // Parse GraphQL query to determine operation type
    // In production, use a proper GraphQL library like graphql-js or apollo-server
    const isMutation = /mutation/i.test(query);
    const isSubscription = /subscription/i.test(query);

    // Route to appropriate resolver
    let result;

    if (isMutation) {
      // Mutations should go to mutation handler
      return {
        statusCode: 400,
        body: JSON.stringify({
          errors: [{ message: 'Use mutation endpoint for mutations' }]
        })
      };
    } else if (isSubscription) {
      // Subscriptions should go to subscription handler
      return {
        statusCode: 400,
        body: JSON.stringify({
          errors: [{ message: 'Use subscription endpoint for subscriptions' }]
        })
      };
    } else {
      // Handle query
      result = await executeQuery(query, Object.values(variables || {}));
    }

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Credentials': true
      },
      body: JSON.stringify({
        data: result.rows
      })
    };
  } catch (error) {
    console.error('Query resolver error:', error);

    return {
      statusCode: 500,
      body: JSON.stringify({
        errors: [{ message: error.message || 'Internal server error' }]
      })
    };
  }
};