import React, { useEffect, useState } from 'react';

const ThemeToggle = () => {
  const [theme, setTheme] = useState(() => localStorage.getItem('devpilot-theme') || 'dark');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('devpilot-theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={`theme-hemisphere-btn ${theme === 'light' ? 'is-light' : ''}`}
      title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <defs>
          <clipPath id="leftHalf">
            <rect x="0" y="0" width="12" height="24" />
          </clipPath>
          <clipPath id="rightHalf">
            <rect x="12" y="0" width="12" height="24" />
          </clipPath>
        </defs>
        {/* Left hemisphere */}
        <circle cx="12" cy="12" r="10" fill="#f97316" clipPath="url(#leftHalf)" />
        {/* Right hemisphere */}
        <circle cx="12" cy="12" r="10" fill="#fafaf9" clipPath="url(#rightHalf)" />
        {/* Outer crisp ring */}
        <circle
          cx="12"
          cy="12"
          r="10"
          stroke={theme === 'dark' ? '#3f3a35' : '#d6d3d1'}
          strokeWidth="1.5"
        />
      </svg>
    </button>
  );
};

export default ThemeToggle;
