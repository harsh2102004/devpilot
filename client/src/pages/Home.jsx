import React, { useContext, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import {
  Terminal,
  MessageSquare,
  GitPullRequest,
  CheckCircle2,
  FileCode2,
} from 'lucide-react';
import DevPilotLogo from '../components/DevPilotLogo';
import ThemeToggle from '../components/ThemeToggle';
import ParticleWaveCanvas from '../components/ParticleWaveCanvas';
import './Home.css';

const Home = () => {
  const { user, loading } = useContext(AuthContext);
  const [previewTab, setPreviewTab] = useState('qa');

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

      {/* Asymmetric Interactive Workbench (replaces generic macOS mockup & 3-col cards) */}
      <section id="preview" className="wb-section">
        <div className="wb-grid">
          {/* Left: Numbered Editorial Step Selector */}
          <div id="capabilities" className="wb-steps" role="tablist" aria-label="Workflow steps">
            <button
              type="button"
              role="tab"
              aria-selected={previewTab === 'qa'}
              className={`wb-step ${previewTab === 'qa' ? 'active' : ''}`}
              onClick={() => setPreviewTab('qa')}
            >
              <span className="wb-step-num">01</span>
              <div className="wb-step-copy">
                <h3>Ask with exact citations</h3>
                <p>Trace functions, imports, and callers across any repository straight to file and line numbers.</p>
              </div>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={previewTab === 'sandbox'}
              className={`wb-step ${previewTab === 'sandbox' ? 'active' : ''}`}
              onClick={() => setPreviewTab('sandbox')}
            >
              <span className="wb-step-num">02</span>
              <div className="wb-step-copy">
                <h3>Isolate failing test runs</h3>
                <p>Execute suites inside network-isolated containers with structured pass/fail trace extraction.</p>
              </div>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={previewTab === 'pr'}
              className={`wb-step ${previewTab === 'pr' ? 'active' : ''}`}
              onClick={() => setPreviewTab('pr')}
            >
              <span className="wb-step-num">03</span>
              <div className="wb-step-copy">
                <h3>Verify patches before PR</h3>
                <p>Generate minimal diffs, validate syntax, confirm all tests pass, and open a clean pull request.</p>
              </div>
            </button>
          </div>

          {/* Right: Clean Output Surface (no fake macOS chrome) */}
          <div className="wb-stage">
            <div className="wb-stage-accent" />
            <div className="wb-stage-meta">
              <span className="wb-stage-repo">expressjs/express</span>
              <span className="wb-stage-branch">master</span>
              {previewTab === 'pr' && (
                <span className="wb-stage-badge pass">
                  <CheckCircle2 size={12} />
                  <span>20/20 passing</span>
                </span>
              )}
              {previewTab === 'sandbox' && (
                <span className="wb-stage-badge fail">4 failing</span>
              )}
            </div>

            {previewTab === 'qa' && (
              <div className="wb-stage-body">
                <div className="wb-q-line">How does Express configure strong vs weak ETags?</div>
                <p className="wb-a-text">
                  Strong and weak generators are created in <code>lib/utils.js</code> via <code>createETagGenerator</code> and selected by <code>compileETag</code>.
                </p>
                <div className="wb-cites">
                  <span className="preview-citation">
                    <FileCode2 size={12} />
                    <span>lib/utils.js : 40–51</span>
                  </span>
                  <span className="preview-citation">
                    <FileCode2 size={12} />
                    <span>lib/utils.js : 148–168</span>
                  </span>
                </div>
                <pre className="preview-code">
                  {`40 | exports.etag = createETagGenerator({ weak: false })
51 | exports.wetag = createETagGenerator({ weak: true })`}
                </pre>
              </div>
            )}

            {previewTab === 'sandbox' && (
              <div className="wb-stage-body">
                <div className="wb-q-line"><code>mocha test/utils.js</code></div>
                <pre className="preview-code">
                  {`  utils.etag(body, encoding)
    1) should support strings
    2) should support utf8 strings
    ✔ 16 passing (23ms)
    ✖  4 failing

  AssertionError: Expected values to be strictly equal:
    at Context.<anonymous> (test/utils.js:9:12)`}
                </pre>
              </div>
            )}

            {previewTab === 'pr' && (
              <div className="wb-stage-body">
                <div className="wb-q-line"><code>lib/utils.js</code></div>
                <pre className="preview-code">
                  {`--- a/lib/utils.js
+++ b/lib/utils.js
@@ -37,7 +37,7 @@
-exports.etag = createETagGenerator({ weak: true })
+exports.etag = createETagGenerator({ weak: false })`}
                </pre>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
