import React from 'react';

const DevPilotLogo = ({ size = 32 }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        rx="9"
        fill="#161412"
        stroke="#2f2a26"
        strokeWidth="1.5"
      />
      {/* Left code bracket */}
      <path
        d="M14 13L8.5 20L14 27"
        stroke="#a8a29e"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Right code bracket */}
      <path
        d="M26 13L31.5 20L26 27"
        stroke="#a8a29e"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Pilot compass / delta arrow in warm amber */}
      <path
        d="M20 11L24.5 25L20 22.2L15.5 25L20 11Z"
        fill="#f97316"
      />
    </svg>
  );
};

export default DevPilotLogo;
