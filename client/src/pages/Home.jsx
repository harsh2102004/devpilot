import React, { useContext } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { 
  ArrowRight, 
  Terminal,
  Layers,
  Cpu,
  ShieldCheck
} from 'lucide-react';
import './Home.css';

const Home = () => {
  const { user, loading } = useContext(AuthContext);

  // If user is already authenticated, redirect straight to their cockpit dashboard
  if (!loading && user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="home-container">
      {/* Hero Section */}
      <div className="hero-section">
        <div className="hero-badge">
          <Terminal size={13} />
          <span>AST + Hybrid Vector Search</span>
        </div>

        <h1 className="hero-title">
          Query, map, and verify <br />
          <span className="hero-title-muted">your repositories.</span>
        </h1>

        <p className="hero-subtitle">
          DevPilot parses JavaScript and TypeScript ASTs into a dependency graph and pairs it with vector search for grounded answers, sandboxed test runs, and patch previews.
        </p>

        <div className="hero-actions">
          <Link to="/register" className="btn btn-primary">
            <span>Get started</span>
            <ArrowRight size={16} />
          </Link>
          <Link to="/login" className="btn btn-secondary">
            <span>Sign in</span>
          </Link>
        </div>
      </div>

      {/* Feature Highlights Grid */}
      <div className="features-grid">
        <div className="glass-card feature-card">
          <div className="feature-icon-box">
            <Layers size={20} />
          </div>
          <h3 className="feature-title">AST Code Graph</h3>
          <p className="feature-desc">
            Parses functions, classes, and cross-file imports with Babel into a directed dependency graph stored in MongoDB.
          </p>
        </div>

        <div className="glass-card feature-card">
          <div className="feature-icon-box">
            <Cpu size={20} />
          </div>
          <h3 className="feature-title">Hybrid Retrieval</h3>
          <p className="feature-desc">
            Combines Pinecone vector search with 1-hop graph traversal so answers include callers, callees, and related imports.
          </p>
        </div>

        <div className="glass-card feature-card">
          <div className="feature-icon-box">
            <Terminal size={20} />
          </div>
          <h3 className="feature-title">Streaming Citations</h3>
          <p className="feature-desc">
            Streams responses over Server-Sent Events with exact file paths, line ranges, and retrieved source context.
          </p>
        </div>

        <div className="glass-card feature-card">
          <div className="feature-icon-box">
            <ShieldCheck size={20} />
          </div>
          <h3 className="feature-title">Tenant Isolation</h3>
          <p className="feature-desc">
            Projects are isolated by metadata filters and AES-256-GCM encrypted repository tokens, with sandboxed test execution.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Home;
