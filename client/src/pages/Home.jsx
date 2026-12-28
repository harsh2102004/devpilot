import React, { useContext, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import DevPilotLogo from '../components/DevPilotLogo';
import ThemeToggle from '../components/ThemeToggle';
import ParticleWaveCanvas from '../components/ParticleWaveCanvas';
import './Home.css';

const ABSTRACT_MODES = [
  {
    id: 'qa',
    code: 'AST // RAG',
    title: 'Semantic Topology',
    metric: '1-HOP GRAPH · 3072-DIM',
    caption: 'Symbols, callers, and imports fused into a single retrieval vector.',
  },
  {
    id: 'sandbox',
    code: 'DOCKER // ISOLATION',
    title: 'Zero-Net Containment',
    metric: '--NETWORK NONE · UID 1000',
    caption: 'Ephemeral alpine sandboxes execute untrusted suites without host access.',
  },
  {
    id: 'pr',
    code: 'DIFF // VERIFY',
    title: 'Self-Healing Loop',
    metric: '3 ATTEMPTS · AST GUARDED',
    caption: 'Candidate patches are syntax-checked and test-verified before any PR.',
  },
];

const Home = () => {
  const { user, loading } = useContext(AuthContext);
  const [activeMode, setActiveMode] = useState('qa');
  const currentMode = ABSTRACT_MODES.find((m) => m.id === activeMode) || ABSTRACT_MODES[0];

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
            <a href="#preview">Workspace</a>
            <a href="#capabilities">Capabilities</a>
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

      {/* Abstract Kinetic Topology Showcase */}
      <section id="preview" className="abs-section">
        <div className="abs-frame">
          {/* Left: Minimal Brutalist Mode Rail */}
          <div id="capabilities" className="abs-rail" role="tablist" aria-label="Core engines">
            {ABSTRACT_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={activeMode === mode.id}
                className={`abs-node-btn ${activeMode === mode.id ? 'active' : ''}`}
                onClick={() => setActiveMode(mode.id)}
              >
                <span className="abs-code">{mode.code}</span>
                <span className="abs-title">{mode.title}</span>
                <span className="abs-metric">{mode.metric}</span>
              </button>
            ))}

            <p className="abs-caption">{currentMode.caption}</p>
          </div>

          {/* Right: Live Abstract Geometric SVG Canvas */}
          <div className={`abs-canvas abs-mode-${activeMode}`} aria-hidden="true">
            <svg viewBox="0 0 640 420" className="abs-svg" fill="none">
              <defs>
                <linearGradient id="absGradMain" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#f97316" />
                  <stop offset="50%" stopColor="#ec4899" />
                  <stop offset="100%" stopColor="#8b5cf6" />
                </linearGradient>
                <linearGradient id="absGradSoft" x1="100%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#f97316" stopOpacity="0.05" />
                </linearGradient>
                <radialGradient id="absGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#ec4899" stopOpacity="0.28" />
                  <stop offset="60%" stopColor="#8b5cf6" stopOpacity="0.08" />
                  <stop offset="100%" stopColor="#000000" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Subtle architectural crosshair grid */}
              <line x1="320" y1="20" x2="320" y2="400" className="abs-hairline" />
              <line x1="40" y1="210" x2="600" y2="210" className="abs-hairline" />
              <circle cx="320" cy="210" r="175" className="abs-orbit abs-orbit-slow" />
              <circle cx="320" cy="210" r="118" className="abs-orbit abs-orbit-rev" />
              <circle cx="320" cy="210" r="145" fill="url(#absGlow)" />

              {activeMode === 'qa' && (
                <g className="abs-layer">
                  {/* Constellation Bezier arcs */}
                  <path d="M130 130 C220 70, 270 140, 320 210" className="abs-arc" stroke="url(#absGradMain)" />
                  <path d="M150 300 C230 330, 280 270, 320 210" className="abs-arc" stroke="url(#absGradMain)" />
                  <path d="M510 115 C430 95, 380 155, 320 210" className="abs-arc" stroke="url(#absGradMain)" />
                  <path d="M495 305 C420 340, 370 265, 320 210" className="abs-arc" stroke="url(#absGradMain)" />
                  <path d="M130 130 Q320 40 510 115" className="abs-arc-ghost" />
                  <path d="M150 300 Q320 385 495 305" className="abs-arc-ghost" />

                  {/* Outer AST nodes */}
                  <polygon points="130,118 142,130 130,142 118,130" className="abs-diamond" />
                  <polygon points="150,288 162,300 150,312 138,300" className="abs-diamond" />
                  <polygon points="510,103 522,115 510,127 498,115" className="abs-diamond" />
                  <polygon points="495,293 507,305 495,317 483,305" className="abs-diamond" />

                  {/* Center vector prism */}
                  <polygon points="320,162 362,210 320,258 278,210" fill="url(#absGradSoft)" stroke="url(#absGradMain)" strokeWidth="2.5" />
                  <circle cx="320" cy="210" r="7" fill="url(#absGradMain)" />
                </g>
              )}

              {activeMode === 'sandbox' && (
                <g className="abs-layer">
                  {/* Hexagonal containment shield */}
                  <polygon
                    points="320,58 452,134 452,286 320,362 188,286 188,134"
                    fill="url(#absGradSoft)"
                    stroke="url(#absGradMain)"
                    strokeWidth="2.5"
                    className="abs-hex-outer"
                  />
                  <polygon
                    points="320,105 410,157 410,263 320,315 230,263 230,157"
                    className="abs-hex-inner"
                  />
                  {/* Blocked external vectors */}
                  <line x1="70" y1="210" x2="165" y2="210" className="abs-arc" stroke="url(#absGradMain)" />
                  <line x1="165" y1="194" x2="165" y2="226" stroke="#f97316" strokeWidth="2.5" />
                  <line x1="570" y1="210" x2="475" y2="210" className="abs-arc" stroke="url(#absGradMain)" />
                  <line x1="475" y1="194" x2="475" y2="226" stroke="#8b5cf6" strokeWidth="2.5" />
                  {/* Inner core cube */}
                  <rect x="292" y="182" width="56" height="56" rx="4" transform="rotate(45 320 210)" stroke="url(#absGradMain)" strokeWidth="2.5" fill="none" />
                  <circle cx="320" cy="210" r="6" fill="url(#absGradMain)" />
                </g>
              )}

              {activeMode === 'pr' && (
                <g className="abs-layer">
                  {/* Converging dual-strand diff waves */}
                  <path
                    d="M70 140 C170 60, 230 290, 320 210 C410 130, 470 280, 570 210"
                    className="abs-arc"
                    stroke="url(#absGradMain)"
                  />
                  <path
                    d="M70 280 C170 360, 230 130, 320 210 C410 290, 470 140, 570 210"
                    className="abs-arc-ghost"
                  />
                  {/* Verification lock rings */}
                  <circle cx="320" cy="210" r="48" fill="url(#absGradSoft)" stroke="url(#absGradMain)" strokeWidth="2.5" />
                  <polygon points="320,174 352,210 320,246 288,210" stroke="url(#absGradMain)" strokeWidth="2" fill="none" />
                  <circle cx="70" cy="140" r="5" fill="#f97316" />
                  <circle cx="70" cy="280" r="5" fill="#8b5cf6" />
                  <circle cx="570" cy="210" r="7" fill="url(#absGradMain)" />
                </g>
              )}

              {/* Corner coordinate ticks */}
              <text x="24" y="34" className="abs-svg-tick">0x00 // {activeMode.toUpperCase()}</text>
              <text x="515" y="396" className="abs-svg-tick">VEC:3072 · NET:0</text>
            </svg>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
