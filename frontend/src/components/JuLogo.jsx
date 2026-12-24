import React, { useState } from 'react';

const JU_LOGO_URL = 'https://ju.edu.et/wp-content/uploads/2022/12/main-logo.png';

export default function JuLogo({ height = 52 }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <svg
        width={height}
        height={height}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Jimma University Crest"
      >
        <path
          d="M10 10H54V32C54 45 43 54 32 58C21 54 10 45 10 32V10Z"
          fill="#004A8D"
          stroke="#FFC600"
          strokeWidth="3"
        />
        <circle cx="32" cy="28" r="10" fill="#FFC600" />
        <path d="M22 39H42L38 46H26L22 39Z" fill="#FFFFFF" />
        <text
          x="32"
          y="32"
          textAnchor="middle"
          fill="#004A8D"
          fontSize="11"
          fontWeight="800"
          fontFamily="sans-serif"
        >
          JU
        </text>
      </svg>
    );
  }

  return (
    <img
      src={JU_LOGO_URL}
      alt="Jimma University Logo"
      className="ju-logo-img"
      style={{ height, width: 'auto' }}
      onError={() => setFailed(true)}
    />
  );
}
