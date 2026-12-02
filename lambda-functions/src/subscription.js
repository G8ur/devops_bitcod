/**
 * GraphQL Subscription Handler
 * Handles real-time subscriptions via WebSocket
 */

// Note: For WebSocket-based subscriptions, AWS API Gateway WebSocket APIs
// or AppSync Subscriptions are recommended
// This is a simplified example using the HTTP fallback

const { SecretsManagerClient, GetSecretValueCommand } = require('@aws-sdk/client-secrets-manager');

// Environment variables
const DB_SECRET_NAME = process.env.DB_SECRET_NAME;
const REGION = process.env.REGION || 'us-east-1';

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
 * GraphQL subscription resolver handler
 * Note: Real subscriptions require WebSocket support
 */
exports.handler = async (event) => {
  console.log('Subscription request received:', JSON.stringify(event, null, 2));

  try {
    const body = typeof event.body === 'string'
      ? JSON.parse(event.body)
      : event.body;

    const { query, variables } = body;

    // Validate request
    if (!query) {
      return {
        statusCode: 400,
        body: JSON.stringify({
          errors: [{ message: 'Subscription query is required' }]
        })
      };
    }

    // Check for valid subscription
    const isSubscription = /subscription/i.test(query);
    if (!isSubscription) {
      return {
        statusCode: 400,
        body: JSON.stringify({
          errors: [{ message: 'Invalid subscription query' }]
        })
      };
    }

    // Parse subscription type
    const userCreatedMatch = query.match(/subscription\s+onUserCreated/i);
    const postCreatedMatch = query.match(/subscription\s+onPostCreated/i);

    let response;

    if (userCreatedMatch || postCreatedMatch) {
      // For HTTP-based subscription polling (not true real-time)
      // In production, use AppSync or API Gateway WebSocket APIs

      // Acknowledge subscription
      response = {
        data: {
          subscriptionId: `sub_${Date.now()}`,
          type: isSubscription ? 'ACTIVE' : 'INACTIVE'
        }
      };
    } else {
      response = {
        errors: [{ message: 'Unsupported subscription type' }]
      };
    }

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Credentials': true
      },
      body: JSON.stringify(response)
    };
  } catch (error) {
    console.error('Subscription handler error:', error);

    return {
      statusCode: 500,
      body: JSON.stringify({
        errors: [{ message: error.message || 'Internal server error' }]
      })
    };
  }
};