import React from 'react';
import { useQuery, gql } from '@apollo/client';
import { Link } from 'react-router-dom';

const GET_STATS = gql`
  query GetStats {
    userCount
    postCount
  }
`;

const Home: React.FC = () => {
  const { loading, error, data } = useQuery(GET_STATS);

  return (
    <div style={{ padding: '2rem' }}>
      <h1>GraphQL Serverless Dashboard</h1>

      {loading && <p>Loading stats...</p>}
      {error && <p>Error: {error.message}</p>}

      {data && (
        <div style={{ display: 'flex', gap: '2rem' }}>
          <div style={{ padding: '1rem', border: '1px solid #ccc', borderRadius: '8px' }}>
            <h3>Users</h3>
            <p>{data.userCount}</p>
          </div>
          <div style={{ padding: '1rem', border: '1px solid #ccc', borderRadius: '8px' }}>
            <h3>Posts</h3>
            <p>{data.postCount}</p>
          </div>
        </div>
      )}

      <div style={{ marginTop: '2rem' }}>
        <h2>Quick Links</h2>
        <ul>
          <li><Link to="/users">Manage Users</Link></li>
          <li><Link to="/posts">Manage Posts</Link></li>
        </ul>
      </div>
    </div>
  );
};

export default Home;