# Frontend - GraphQL Serverless Dashboard

A React-based dashboard for managing users and posts in a serverless GraphQL architecture.

## Features

- **Real-time Data**: Apollo Client with GraphQL
- **Responsive Design**: Mobile-friendly UI
- **Type Safety**: TypeScript throughout
- **State Management**: Apollo Client cache
- **Authentication**: JWT token support
- **Subscriptions**: WebSocket-based real-time updates

## Tech Stack

- **React 18**: Latest React with concurrent features
- **Vite**: Fast build tool
- **TypeScript**: Type safety
- **Apollo Client 3**: GraphQL client
- **React Router**: Client-side routing
- **Tailwind CSS**: Utility-first CSS framework

## Getting Started

### Prerequisites

- Node.js 20.x or higher
- npm or yarn

### Installation

```bash
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev
```

The development server will be available at `http://localhost:3000`.

### Building for Production

```bash
npm run build
```

The optimized build will be output to the `build/` directory.

### Linting

```bash
# Check for issues
npm run lint

# Auto-fix issues
npm run lint -- --fix
```

### Testing

```bash
# Run tests
npm test

# Run tests in watch mode
npm test -- --watch
```

## Project Structure

```
frontend/src/
├── apollo/           # Apollo Client configuration
├── components/       # Reusable UI components
├── hooks/            # Custom React hooks
│   └── useAuth.ts    # Authentication hook
├── pages/            # Page-level components
│   ├── Home.tsx      # Dashboard home page
│   ├── Login.tsx     # Login page
│   ├── Users.tsx     # User management page
│   ├── Posts.tsx     # Post management page
│   └── NotFound.tsx  # 404 page
├── App.tsx           # Main application component
├── main.tsx          # Entry point
└── index.css         # Global styles
```

## API Configuration

The frontend connects to the GraphQL API through:

1. **Production**: CloudFront distribution URL
2. **Development**: Local proxy to AWS SAM local

Environment variables (in `.env` file):

```bash
VITE_GRAPHQL_API_URL=https://your-api-id.execute-api.us-east-1.amazonaws.com/dev
VITE_APP_TITLE=GraphQL Serverless Dashboard
```

## Deployment

The frontend is deployed to S3 and served via CloudFront.

```bash
# Build and sync to S3
npm run build
aws s3 sync build/ s3://your-bucket-name --delete

# Invalidate CloudFront cache
aws cloudfront create-invalidation --distribution-id YOUR_DISTRIBUTION_ID --paths "/*"
```

## GraphQL Schema

The frontend uses the following GraphQL schema:

```graphql
type Query {
  __typename: String
  userCount: Int
  postCount: Int
  users(role: RoleFilter): [User!]!
  posts(published: Boolean, author: ID): [Post!]!
  user(id: ID!): User
  post(id: ID!): Post
}

type Mutation {
  createUser(input: UserInput!): User!
  updateUser(id: ID!, input: UserInput!): User!
  deleteUser(id: ID!): Boolean!
  createPost(input: PostInput!): Post!
  updatePost(id: ID!, input: PostInput!): Post!
  deletePost(id: ID!): Boolean!
}

type Subscription {
  onUserCreated: User!
  onPostCreated: Post!
}

enum Role {
  USER
  ADMIN
  MODERATOR
}

input UserInput {
  email: String!
  name: String
  role: Role
}

input PostInput {
  title: String!
  content: String
  author: ID
  category: String
  published: Boolean
}

type User {
  id: ID!
  email: String!
  name: String
  role: Role
  createdAt: String
  updatedAt: String
}

type Post {
  id: ID!
  title: String!
  content: String
  author: User
  category: String
  published: Boolean
  views: Int
  createdAt: String
  updatedAt: String
}

enum RoleFilter {
  USER
  ADMIN
  MODERATOR
}
```

## Components

### Layout Component

Main layout with navigation header.

```jsx
<Layout>
  <Route path="/" element={<Home />} />
</Layout>
```

### Apollo Provider

Wraps the app with Apollo Client context.

```tsx
import { ApolloProvider } from '@apollo/client';
import { client } from './apollo/client';

<ApolloProvider client={client}>
  <App />
</ApolloProvider>
```

## Styling

CSS variables are defined in `index.css`:

```css
:root {
  --color-primary: #3b82f6;
  --color-secondary: #64748b;
  --color-success: #22c55e;
  --color-warning: #f59e0b;
  --color-error: #ef4444;
}
```

## Environment Variables

| Variable | Description | Default |
|------------|-------------|---------|
| VITE_GRAPHQL_API_URL | GraphQL endpoint | localhost |
| VITE_APP_TITLE | App title | GraphQL Dashboard |
| VITE_ENABLE_SUBSCRIPTIONS | WebSocket subscriptions | true |

## Performance Optimizations

- Code splitting via dynamic imports
- Apollo Client cache normalization
- Image optimization via CloudFront
- Minified CSS with Tailwind purge

## Browser Support

- Chrome 88+
- Firefox 85+
- Safari 14+
- Edge 88+

## License

MIT © 2026 GraphQL Serverless Project