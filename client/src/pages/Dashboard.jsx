import React, { useContext, useEffect, useState } from 'react';
import { AuthContext } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  FolderGit2,
  GitBranch,
  RefreshCw,
  Plus,
  Terminal,
  Loader2,
  AlertCircle,
  MessageSquare,
  FlaskConical,
  Trash2,
  ExternalLink,
  ArrowUpRight
} from 'lucide-react';
import CreateProjectModal from '../components/CreateProjectModal';
import CodebaseChatDrawer from '../components/CodebaseChatDrawer';
import TestCockpitModal from '../components/TestCockpitModal';
import './Dashboard.css';

const STATUS_META = {
  indexed: { label: 'Indexed', color: '#22c55e' },
  scanning: { label: 'Scanning...', color: '#f97316' },
  connected: { label: 'Connected', color: '#38bdf8' },
  'scan-failed': { label: 'Scan Failed', color: '#ef4444' },
  disconnected: { label: 'Pending', color: '#78716c' },
};

const Dashboard = () => {
  const { user, loading: authLoading } = useContext(AuthContext);
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [error, setError] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedChatProject, setSelectedChatProject] = useState(null);
  const [selectedTestProject, setSelectedTestProject] = useState(null);
  const [railSection, setRailSection] = useState('repos'); // 'repos' | 'chat' | 'tests'
  const [activeTab, setActiveTab] = useState('all');
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/login');
    }
  }, [user, authLoading, navigate]);

  const fetchProjects = async () => {
    try {
      setLoadingProjects(true);
      setError('');
      const res = await axios.get('http://localhost:5000/api/projects');
      setProjects(res.data.data || []);
    } catch (err) {
      console.error('Error fetching projects:', err);
      setError(err.response?.data?.message || 'Failed to load projects');
    } finally {
      setLoadingProjects(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchProjects();
    }
  }, [user]);

  useEffect(() => {
    const hasScanning = projects.some((p) => p.status === 'scanning');
    if (!hasScanning) return;
    const timer = setInterval(() => {
      axios.get('http://localhost:5000/api/projects')
        .then((res) => setProjects(res.data.data || []))
        .catch(() => {});
    }, 4000);
    return () => clearInterval(timer);
  }, [projects]);

  const handleProjectCreated = (newProject) => {
    setProjects((prev) => [newProject, ...prev]);
  };

  const handleDeleteProject = async (projectId, projectName) => {
    if (!window.confirm(`Delete "${projectName}"?`)) return;
    try {
      setDeletingId(projectId);
      await axios.delete(`http://localhost:5000/api/projects/${projectId}`);
      setProjects((prev) => prev.filter((p) => p._id !== projectId));
    } catch (err) {
      console.error('Delete failed:', err);
    } finally {
      setDeletingId(null);
    }
  };

  const handleScanProject = async (projectId) => {
    setProjects((prev) =>
      prev.map((p) => (p._id === projectId ? { ...p, status: 'scanning' } : p))
    );
    try {
      await axios.post(`http://localhost:5000/api/scan/${projectId}`);
    } catch (err) {
      console.error('Scan trigger failed:', err);
      fetchProjects();
    }
  };

  if (authLoading) {
    return (
      <div className="spinner-fullscreen">
        <div className="spinner" style={{ width: '36px', height: '36px' }}></div>
        <p>Loading workspace...</p>
      </div>
    );
  }

  if (!user) return null;

  const activeScansCount = projects.filter((p) => p.status === 'scanning').length;
  const indexedCount = projects.filter((p) => p.status === 'indexed').length;
  const visibleProjects =
    activeTab === 'indexed'
      ? projects.filter((p) => p.status === 'indexed')
      : activeTab === 'scanning'
        ? projects.filter((p) => p.status === 'scanning')
        : projects;

  return (
    <div className="dashboard-shell">
      {/* Left Vertical Icon Rail */}
      <aside className="dashboard-rail" aria-label="Workspace navigation">
        <button
          type="button"
          className={`rail-item ${railSection === 'repos' ? 'active' : ''}`}
          onClick={() => setRailSection('repos')}
        >
          <FolderGit2 size={18} />
          <span>Repositories</span>
        </button>
        <button
          type="button"
          className={`rail-item ${railSection === 'chat' ? 'active' : ''}`}
          onClick={() => setRailSection('chat')}
        >
          <MessageSquare size={18} />
          <span>AI Chat</span>
        </button>
        <button
          type="button"
          className={`rail-item ${railSection === 'tests' ? 'active' : ''}`}
          onClick={() => setRailSection('tests')}
        >
          <FlaskConical size={18} />
          <span>Test Runner</span>
        </button>
        <button
          type="button"
          className="rail-item"
          onClick={() => setIsModalOpen(true)}
        >
          <Plus size={18} />
          <span>New Repo</span>
        </button>
      </aside>

      <div className="dashboard-workspace">
        <div className="dashboard-container">
          {/* Header */}
          <div className="workspace-header">
            <div>
              <h1 className="workspace-title">
                {user.fullName || user.username || 'My'}&rsquo;s Workspace
              </h1>
              <p className="workspace-subtitle">
                Index repositories, ask grounded questions, and verify fixes in isolated containers.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.6rem' }}>
              <button
                className="btn btn-secondary"
                onClick={fetchProjects}
                disabled={loadingProjects}
              >
                <RefreshCw size={14} />
                <span>Refresh</span>
              </button>
              <button
                className="btn btn-primary"
                onClick={() => setIsModalOpen(true)}
              >
                <Plus size={14} />
                <span>New Project</span>
              </button>
            </div>
          </div>

          {/* Sleek Inline Metric Strip (no boxy cards) */}
          <div className="metric-strip">
            <div className="metric-inline">
              <span className="metric-inline-val">{projects.length}</span>
              <span className="metric-inline-label">Repositories</span>
            </div>
            <div className="metric-inline">
              <span className="metric-inline-val success">{indexedCount}</span>
              <span className="metric-inline-label">Indexed</span>
            </div>
            <div className="metric-inline">
              <span className="metric-inline-val">{activeScansCount}</span>
              <span className="metric-inline-label">Scanning</span>
            </div>
          </div>

          {error && (
            <div className="alert-error" style={{ marginBottom: '1.25rem' }}>
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {/* Section 1: Repositories List */}
          {railSection === 'repos' && (
            <>
              <div className="workspace-tabs">
                <button
                  type="button"
                  className={`workspace-tab ${activeTab === 'all' ? 'active' : ''}`}
                  onClick={() => setActiveTab('all')}
                >
                  All ({projects.length})
                </button>
                <button
                  type="button"
                  className={`workspace-tab ${activeTab === 'indexed' ? 'active' : ''}`}
                  onClick={() => setActiveTab('indexed')}
                >
                  Indexed ({indexedCount})
                </button>
                <button
                  type="button"
                  className={`workspace-tab ${activeTab === 'scanning' ? 'active' : ''}`}
                  onClick={() => setActiveTab('scanning')}
                >
                  Scanning ({activeScansCount})
                </button>
              </div>

              {loadingProjects ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '3rem 0', color: 'var(--text-secondary)' }}>
                  <Loader2 size={20} className="spinner" />
                  <span>Loading repositories...</span>
                </div>
              ) : visibleProjects.length === 0 ? (
                <div style={{ padding: '3.5rem 0', textAlign: 'center', maxWidth: '400px', margin: '0 auto' }}>
                  <Terminal size={28} color="var(--accent-blue)" style={{ marginBottom: '0.75rem' }} />
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 600, marginBottom: '0.4rem' }}>
                    {projects.length === 0 ? 'No repositories yet' : 'No matching repositories'}
                  </h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
                    {projects.length === 0
                      ? 'Add a GitHub repository to index its code and start chatting or running tests.'
                      : 'Switch tabs or add a new repository.'}
                  </p>
                  {projects.length === 0 && (
                    <button className="btn btn-primary" onClick={() => setIsModalOpen(true)}>
                      <Plus size={15} />
                      <span>Add Repository</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="repo-list">
                  {visibleProjects.map((proj) => {
                    const meta = STATUS_META[proj.status] || STATUS_META.disconnected;
                    return (
                      <div key={proj._id} className="repo-row">
                        <div className="repo-row-main">
                          <FolderGit2 size={18} className="repo-row-icon" />
                          <div className="repo-row-info">
                            <div className="repo-row-title-line">
                              <span className="repo-row-name">{proj.name}</span>
                              <span className="repo-status-inline">
                                <span className="repo-status-dot" style={{ backgroundColor: meta.color }} />
                                {meta.label}
                              </span>
                              <span className="repo-branch-pill">
                                <GitBranch size={12} />
                                {proj.repoBranch || 'main'}
                              </span>
                            </div>
                            <div className="repo-row-meta">
                              <span>{proj.description || 'No description'}</span>
                              {proj.repoUrl && (
                                <a
                                  href={proj.repoUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="repo-row-link"
                                >
                                  <span>{proj.repoUrl.replace(/^https?:\/\/(www\.)?github\.com\//, '')}</span>
                                  <ExternalLink size={11} />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="repo-row-actions">
                          <button
                            type="button"
                            className="row-btn"
                            onClick={() => handleScanProject(proj._id)}
                            disabled={!proj.repoUrl || proj.status === 'scanning'}
                          >
                            {proj.status === 'scanning' ? <Loader2 size={13} className="spinner" /> : <RefreshCw size={13} />}
                            <span>{proj.status === 'scanning' ? 'Scanning' : proj.status === 'indexed' ? 'Re-index' : 'Index'}</span>
                          </button>
                          <button
                            type="button"
                            className="row-btn"
                            onClick={() => setSelectedTestProject(proj)}
                          >
                            <FlaskConical size={13} />
                            <span>Tests</span>
                          </button>
                          <button
                            type="button"
                            className="row-btn primary"
                            onClick={() => setSelectedChatProject(proj)}
                          >
                            <MessageSquare size={13} />
                            <span>Chat</span>
                          </button>
                          <button
                            type="button"
                            className="row-btn danger"
                            onClick={() => handleDeleteProject(proj._id, proj.name)}
                            disabled={deletingId === proj._id}
                            aria-label={`Delete ${proj.name}`}
                          >
                            {deletingId === proj._id ? <Loader2 size={13} className="spinner" /> : <Trash2 size={13} />}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* Section 2: AI Chat Repository Picker */}
          {railSection === 'chat' && (
            <div className="picker-section">
              <h2 className="picker-heading">Choose a repository to chat with</h2>
              <p className="picker-sub">Select any repository below to open its AI codebase chat drawer.</p>
              {projects.length === 0 ? (
                <button className="btn btn-primary" onClick={() => setIsModalOpen(true)}>
                  <Plus size={15} />
                  <span>Add First Repository</span>
                </button>
              ) : (
                <div className="repo-list">
                  {projects.map((proj) => {
                    const meta = STATUS_META[proj.status] || STATUS_META.disconnected;
                    return (
                      <div key={proj._id} className="repo-row">
                        <div className="repo-row-main">
                          <MessageSquare size={18} className="repo-row-icon" />
                          <div className="repo-row-info">
                            <div className="repo-row-title-line">
                              <span className="repo-row-name">{proj.name}</span>
                              <span className="repo-status-inline">
                                <span className="repo-status-dot" style={{ backgroundColor: meta.color }} />
                                {meta.label}
                              </span>
                            </div>
                            <div className="repo-row-meta">
                              <span>{proj.repoUrl ? proj.repoUrl.replace(/^https?:\/\/(www\.)?github\.com\//, '') : 'No URL'}</span>
                            </div>
                          </div>
                        </div>
                        <div className="repo-row-actions">
                          {proj.status !== 'indexed' && proj.status !== 'scanning' && proj.repoUrl && (
                            <button type="button" className="row-btn" onClick={() => handleScanProject(proj._id)}>
                              <RefreshCw size={13} />
                              <span>Index First</span>
                            </button>
                          )}
                          <button type="button" className="row-btn primary" onClick={() => setSelectedChatProject(proj)}>
                            <span>Open Chat</span>
                            <ArrowUpRight size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Section 3: Test Runner Repository Picker */}
          {railSection === 'tests' && (
            <div className="picker-section">
              <h2 className="picker-heading">Choose a repository to test</h2>
              <p className="picker-sub">Select any repository below to run its test suite in an isolated container and generate fixes.</p>
              {projects.length === 0 ? (
                <button className="btn btn-primary" onClick={() => setIsModalOpen(true)}>
                  <Plus size={15} />
                  <span>Add First Repository</span>
                </button>
              ) : (
                <div className="repo-list">
                  {projects.map((proj) => (
                    <div key={proj._id} className="repo-row">
                      <div className="repo-row-main">
                        <FlaskConical size={18} className="repo-row-icon" />
                        <div className="repo-row-info">
                          <div className="repo-row-title-line">
                            <span className="repo-row-name">{proj.name}</span>
                            <span className="repo-branch-pill">
                              <GitBranch size={12} />
                              {proj.repoBranch || 'main'}
                            </span>
                          </div>
                          <div className="repo-row-meta">
                            <span>{proj.repoUrl ? proj.repoUrl.replace(/^https?:\/\/(www\.)?github\.com\//, '') : 'No URL'}</span>
                          </div>
                        </div>
                      </div>
                      <div className="repo-row-actions">
                        <button type="button" className="row-btn primary" onClick={() => setSelectedTestProject(proj)}>
                          <span>Open Test Runner</span>
                          <ArrowUpRight size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <CreateProjectModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onProjectCreated={handleProjectCreated}
      />

      <CodebaseChatDrawer
        isOpen={Boolean(selectedChatProject)}
        onClose={() => setSelectedChatProject(null)}
        project={selectedChatProject}
      />

      <TestCockpitModal
        isOpen={Boolean(selectedTestProject)}
        onClose={() => setSelectedTestProject(null)}
        project={selectedTestProject}
        onAskAiToFix={() => {
          setSelectedChatProject(selectedTestProject);
          setSelectedTestProject(null);
        }}
      />
    </div>
  );
};

export default Dashboard;
