/**
 * GraphQL Mutation Resolver
 * Handles write operations for the GraphQL API
 */

const { SecretsManagerClient, GetSecretValueCommand } = require('@aws-sdk/client-secrets-manager');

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
 * Execute database mutation
 */
async function executeMutation(table, action, key, value) {
  const credentials = await getDbCredentials();

  console.log(`Executing mutation: ${action} on ${table}`);
  console.log(`Key: ${key}, Value: ${JSON.stringify(value)}`);

  // In production, use parameterized queries with proper escaping
  // Example for PostgreSQL with node-postgres:
  // const res = await pool.query(
  //   `INSERT INTO ${table} (${key}) VALUES ($1) RETURNING *`,
  //   [JSON.stringify(value)]
  // );

  // Mock response for demonstration
  return {
    rows: [{ id: Date.now(), ...value, createdAt: new Date().toISOString() }],
    rowCount: 1,
    command: 'INSERT'
  };
}

/**
 * GraphQL mutation resolver handler
 */
exports.handler = async (event) => {
  console.log('Mutation request received:', JSON.stringify(event, null, 2));

  try {
    // Parse the GraphQL query from the request body
    const body = typeof event.body === 'string'
      ? JSON.parse(event.body)
      : event.body;

    const { query, variables } = body;

    // Validate request
    if (!query) {
      return {
        statusCode: 400,
        body: JSON.stringify({
          errors: [{ message: 'GraphQL mutation is required' }]
        })
      };
    }

    // Check for subscription (should not reach mutation handler)
    const isSubscription = /subscription/i.test(query);
    if (isSubscription) {
      return {
        statusCode: 400,
        body: JSON.stringify({
          errors: [{ message: 'Use subscription endpoint for subscriptions' }]
        })
      };
    }

    // Parse mutation type from query
    const createUserMatch = query.match(/mutation\s+createUser/i);
    const updateUserMatch = query.match(/mutation\s+updateUser/i);
    const deleteUserMatch = query.match(/mutation\s+deleteUser/i);
    const createPostMatch = query.match(/mutation\s+createPost/i);
    const deletePostMatch = query.match(/mutation\s+deletePost/i);

    let result;

    if (createUserMatch && variables?.input) {
      result = await executeMutation('users', 'INSERT', 'data', variables.input);
    } else if (updateUserMatch && variables?.id && variables?.input) {
      result = await executeMutation('users', 'UPDATE', 'id', variables.input);
    } else if (deleteUserMatch && variables?.id) {
      result = { rows: [], rowCount: 1, command: 'DELETE' };
    } else if (createPostMatch && variables?.input) {
      result = await executeMutation('posts', 'INSERT', 'data', variables.input);
    } else if (deletePostMatch && variables?.id) {
      result = { rows: [], rowCount: 1, command: 'DELETE' };
    } else {
      return {
        statusCode: 400,
        body: JSON.stringify({
          errors: [{ message: 'Unsupported mutation or missing variables' }]
        })
      };
    }

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Credentials': true
      },
      body: JSON.stringify({
        data: result.rows.length > 0 ? result.rows[0] : null
      })
    };
  } catch (error) {
    console.error('Mutation resolver error:', error);

    return {
      statusCode: 500,
      body: JSON.stringify({
        errors: [{ message: error.message || 'Internal server error' }]
      })
    };
  }
};