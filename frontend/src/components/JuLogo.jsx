import React, { useState } from 'react';

const LOCAL_LOGO_URL = '/img/main-logo.png';
const REMOTE_LOGO_URL = 'https://ju.edu.et/wp-content/uploads/2022/12/main-logo.png';

export default function JuLogo({ height = 44 }) {
  // 0 = local asset, 1 = remote ju.edu.et asset, 2 = inline SVG crest fallback
  const [stage, setStage] = useState(0);

  if (stage === 2) {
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
          fill="#0b437f"
          stroke="#ffd700"
          strokeWidth="3"
        />
        <circle cx="32" cy="28" r="10" fill="#ffd700" />
        <path d="M22 39H42L38 46H26L22 39Z" fill="#FFFFFF" />
        <text
          x="32"
          y="32"
          textAnchor="middle"
          fill="#0b437f"
          fontSize="11"
          fontWeight="800"
          fontFamily="sans-serif"
        >
          JU
        </text>
      </svg>
    );
  }

  const src = stage === 0 ? LOCAL_LOGO_URL : REMOTE_LOGO_URL;

  return (
    <img
      src={src}
      alt="Jimma University Logo"
      className="ju-logo-img"
      style={{ height, width: 'auto', objectFit: 'contain' }}
      onError={() => setStage((s) => Math.min(s + 1, 2))}
    />
  );
}
