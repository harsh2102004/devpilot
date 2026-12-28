import React, { useContext } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import DevPilotLogo from '../components/DevPilotLogo';
import ThemeToggle from '../components/ThemeToggle';
import ParticleWaveCanvas from '../components/ParticleWaveCanvas';
import './Home.css';

const CAPABILITIES = [
  {
    tag: '01 / GRAPH + VECTOR',
    title: 'Codebase-wide context',
    body: 'Babel AST parsing maps functions, callers, and imports into MongoDB alongside 3072-dim Pinecone embeddings for grounded Q&A.',
  },
  {
    tag: '02 / DOCKER SANDBOX',
    title: 'Isolated test execution',
    body: 'Runs Jest, Vitest, Mocha, and Pytest inside ephemeral --network none containers with read-only dependency mounts.',
  },
  {
    tag: '03 / VERIFIED FIXES',
    title: 'Tested before the PR',
    body: 'Diagnoses failing traces, validates candidate patches against AST syntax rules, and confirms green tests before opening a PR.',
  },
];

const Home = () => {
  const { user, loading } = useContext(AuthContext);

  if (!loading && user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="lc-page">
      {/* Floating Bordered Header */}
      <header className="lc-header-wrap">
        <div className="lc-header">
          <Link to="/" className="lc-brand">
            <DevPilotLogo size={26} />
            <span>DevPilot</span>
          </Link>

          <nav className="lc-nav-links" aria-label="Landing navigation">
            <a href="#capabilities">Architecture</a>
            <Link to="/login">Sign in</Link>
          </nav>

          <div className="lc-header-right">
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Left-Aligned Hero with Live Particle Wave */}
      <section className="lc-hero">
        <ParticleWaveCanvas />
        <div className="lc-hero-inner">
          <h1 className="lc-hero-title">Own your codebase.</h1>
          <p className="lc-hero-sub">
            Understand, test, and fix repositories with isolated sandboxes and verified pull requests.
          </p>
          <div className="lc-hero-actions">
            <Link to="/register" className="lc-btn-primary">
              <span>Start building</span>
            </Link>
            <Link to="/login" className="lc-btn-secondary">
              <span>Sign in</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Minimal Architectural Spec Grid */}
      <section id="capabilities" className="spec-section">
        <div className="spec-grid">
          {CAPABILITIES.map((item) => (
            <article key={item.tag} className="spec-col">
              <span className="spec-tag">{item.tag}</span>
              <h2 className="spec-title">{item.title}</h2>
              <p className="spec-body">{item.body}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="lc-footer">
        <div className="lc-footer-inner">
          <span className="lc-footer-brand">DevPilot</span>
          <div className="lc-footer-links">
            <a
              href="https://github.com/harsh2102004/devpilot"
              target="_blank"
              rel="noreferrer"
            >
              GitHub
            </a>
            <Link to="/register">Get started</Link>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Home;
