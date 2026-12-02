/**
 * Lambda Authorizer for API Gateway
 * Validates JWT tokens for GraphQL API
 */

const jwt = require('jsonwebtoken');
const { SecretsManagerClient, GetSecretValueCommand } = require('@aws-sdk/client-secrets-manager');

// Environment variables
const JWT_SECRET_ARN = process.env.JWT_SECRET_ARN;
const REGION = process.env.REGION || 'us-east-1';

// Cache for JWT secret
let jwtSecret = null;

/**
 * Retrieve JWT secret from Secrets Manager
 */
async function getJwtSecret() {
  if (jwtSecret) return jwtSecret;

  const client = new SecretsManagerClient({ region: REGION });
  const command = new GetSecretValueCommand({
    SecretId: JWT_SECRET_ARN
  });

  try {
    const response = await client.send(command);
    const secretString = response.SecretString;
    const secretObj = JSON.parse(secretString);
    jwtSecret = secretObj.secret || secretString;
    return jwtSecret;
  } catch (error) {
    console.error('Error retrieving JWT secret:', error);
    throw new Error('Failed to retrieve JWT secret');
  }
}

/**
 * Generate IAM policy for API Gateway
 */
function generatePolicy(principalId, effect, resource) {
  const authResponse = {
    principalId,
    policyDocument: {
      Version: '2012-10-17',
      Statement: [
        {
          Action: 'execute-api:Invoke',
          Resource: resource,
          Effect: effect
        }
      ]
    },
    context: {
      userId: principalId,
      role: 'user',
      authenticated: 'true'
    }
  };
  return authResponse;
}

/**
 * Lambda Authorizer handler
 */
exports.handler = async (event) => {
  console.log('Authorizer event:', JSON.stringify(event, null, 2));

  try {
    const token = event.authorizationToken?.replace('Bearer ', '');

    if (!token) {
      console.error('No token provided');
      return generatePolicy('anonymous', 'Deny', event.methodArn);
    }

    const secret = await getJwtSecret();

    try {
      const decoded = jwt.verify(token, secret);
      console.log('Token verified for user:', decoded.userId || decoded.sub);

      // Token is valid - allow access
      return generatePolicy(decoded.userId || decoded.sub, 'Allow', event.methodArn);
    } catch (jwtError) {
      console.error('Token verification failed:', jwtError.message);
      return generatePolicy('anonymous', 'Deny', event.methodArn);
    }
  } catch (error) {
    console.error('Authorizer error:', error);
    return generatePolicy('anonymous', 'Deny', event.methodArn);
  }
};