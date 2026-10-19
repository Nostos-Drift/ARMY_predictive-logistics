import React from 'react';

export const IndianArmyLogo: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => {
  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="armyGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f3d077" />
          <stop offset="40%" stopColor="#cba135" />
          <stop offset="70%" stopColor="#9a711c" />
          <stop offset="100%" stopColor="#6d4f13" />
        </linearGradient>
        <linearGradient id="swordBlade" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e2e8f0" />
          <stop offset="50%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#64748b" />
        </linearGradient>
      </defs>

      {/* Crossed Swords (Traditional Indian Army Symbol) */}
      <g id="crossed-swords">
        {/* Sword 1: Top-Left to Bottom-Right */}
        <path
          d="M20 22 L78 80 L74 84 L16 26 Z"
          fill="url(#swordBlade)"
        />
        <path
          d="M18 20 L24 26 L22 28 L16 22 Z"
          fill="url(#armyGold)"
        />
        <circle cx="80" cy="82" r="3.5" fill="url(#armyGold)" />
        <path d="M72 74 L84 86" stroke="url(#armyGold)" strokeWidth="3" strokeLinecap="round" />

        {/* Sword 2: Top-Right to Bottom-Left */}
        <path
          d="M80 22 L22 80 L26 84 L84 26 Z"
          fill="url(#swordBlade)"
        />
        <path
          d="M82 20 L76 26 L78 28 L84 22 Z"
          fill="url(#armyGold)"
        />
        <circle cx="20" cy="82" r="3.5" fill="url(#armyGold)" />
        <path d="M28 74 L16 86" stroke="url(#armyGold)" strokeWidth="3" strokeLinecap="round" />
      </g>

      {/* Ashoka Lion Capital (Emblem of India) Centered */}
      <g id="ashoka-capital" transform="translate(25, 12)">
        {/* Base Pedestal with Ashoka Chakra */}
        <rect x="10" y="38" width="30" height="5" rx="1.5" fill="url(#armyGold)" />
        <rect x="7" y="43" width="36" height="4" rx="1" fill="url(#armyGold)" />
        <circle cx="25" cy="40.5" r="2" fill="#1e293b" />

        {/* Three Lions Silhouette */}
        {/* Center Lion */}
        <path
          d="M21 16 C21 10, 29 10, 29 16 C31 16, 33 19, 32 23 C31 27, 32 32, 33 38 L17 38 C18 32, 19 27, 18 23 C17 19, 19 16, 21 16 Z"
          fill="url(#armyGold)"
        />
        {/* Left Lion */}
        <path
          d="M16 20 C14 16, 18 13, 21 17 C20 22, 19 28, 17 38 L11 38 C12 32, 12 25, 16 20 Z"
          fill="url(#armyGold)"
          opacity="0.9"
        />
        {/* Right Lion */}
        <path
          d="M34 20 C36 16, 32 13, 29 17 C30 22, 31 28, 33 38 L39 38 C38 32, 38 25, 34 20 Z"
          fill="url(#armyGold)"
          opacity="0.9"
        />

        {/* Details & Mane contours */}
        <path
          d="M23 18 Q25 21 27 18 Q25 24 23 18"
          stroke="#451a03"
          strokeWidth="0.8"
          fill="none"
        />
      </g>
    </svg>
  );
};
