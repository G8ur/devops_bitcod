import React from 'react';
import { Link, useLocation } from 'react-router-dom';

const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const isRootPath = location.pathname === '/' || location.pathname === '';

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header style={{
        backgroundColor: '#1e293b',
        color: 'white',
        padding: '1rem 2rem',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <h1 style={{ margin: 0, fontSize: '1.5rem' }}>
            GraphQL Dashboard
          </h1>
          {isRootPath && (
            <span style={{
              backgroundColor: '#3b82f6',
              color: 'white',
              padding: '0.25rem 0.5rem',
              borderRadius: '4px',
              fontSize: '0.75rem'
            }}>
              Dashboard
            </span>
          )}
        </div>

        <nav style={{ display: 'flex', gap: '1rem' }}>
          <Link
            to="/users"
            style={({ isActive }) => ({
              color: isActive ? '#3b82f6' : 'white',
              textDecoration: 'none',
              padding: '0.5rem 1rem',
              borderRadius: '4px',
              backgroundColor: isActive ? 'rgba(59, 130, 246, 0.1)' : 'transparent'
            })}
          >
            Users
          </Link>
          <Link
            to="/posts"
            style={({ isActive }) => ({
              color: isActive ? '#3b82f6' : 'white',
              textDecoration: 'none',
              padding: '0.5rem 1rem',
              borderRadius: '4px',
              backgroundColor: isActive ? 'rgba(59, 130, 246, 0.1)' : 'transparent'
            })}
          >
            Posts
          </Link>
          <Link
            to="/login"
            style={({ isActive }) => ({
              color: isActive ? '#3b82f6' : 'white',
              textDecoration: 'none',
              padding: '0.5rem 1rem',
              borderRadius: '4px',
              backgroundColor: isActive ? 'rgba(59, 130, 246, 0.1)' : 'transparent'
            })}
          >
            Login
          </Link>
        </nav>
      </header>

      <main style={{
        flex: 1,
        padding: '2rem',
        backgroundColor: '#f8fafc',
        minHeight: 'calc(100vh - 80px)'
      }}>
        {children}
      </main>

      <footer style={{
        backgroundColor: '#1e293b',
        color: '#94a3b8',
        padding: '1rem 2rem',
        textAlign: 'center',
        fontSize: '0.875rem'
      }}>
        <p>
          GraphQL Serverless Architecture &copy; {new Date().getFullYear()} |
          Built with React, AWS Lambda, and RDS
        </p>
        <p style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}>
          Region: {import.meta.env.VITE_AWS_REGION || 'us-east-1'}
        </p>
      </footer>
    </div>
  );
};

export default Layout;