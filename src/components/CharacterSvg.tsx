import React, { useId } from 'react';
import { HeroId, MonsterArchetype } from '../types/game';

export const TitleCrestSvg: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 640 210"
    className={className}
    role="img"
    aria-label="LANDS of NUMERIA: Math Monster Adventure"
  >
    <defs>
      <linearGradient id="goldTitleGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="50%" stopColor="#f59e0b" />
        <stop offset="100%" stopColor="#b45309" />
      </linearGradient>
      <linearGradient id="cyanRuneGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#38bdf8" />
        <stop offset="50%" stopColor="#a7f3d0" />
        <stop offset="100%" stopColor="#38bdf8" />
      </linearGradient>
      <filter id="titleDrop" x="-10%" y="-10%" width="120%" height="120%">
        <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#020617" floodOpacity="0.85" />
      </filter>
    </defs>

    {/* Crest Shield Emblem */}
    <g transform="translate(26, 20)" filter="url(#titleDrop)">
      <path
        d="M44 4 L84 18 L78 68 C74 96 44 114 44 114 C44 114 14 96 10 68 L4 18 Z"
        fill="#1e293b"
        stroke="url(#goldTitleGrad)"
        strokeWidth="4"
      />
      <path
        d="M44 16 L72 26 L67 64 C64 84 44 98 44 98 C44 98 24 84 21 64 L16 26 Z"
        fill="#0f172a"
        stroke="#38bdf8"
        strokeWidth="1.5"
        strokeOpacity="0.6"
      />
      {/* Crossed Sword & Pi Rune */}
      <path d="M26 78 L64 32" stroke="#e2e8f0" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M58 28 L66 30 L64 38" fill="#fbbf24" />
      <text
        x="44"
        y="68"
        textAnchor="middle"
        fill="url(#goldTitleGrad)"
        fontSize="36"
        fontWeight="800"
        fontFamily="Cinzel, Georgia, serif"
      >
        π
      </text>
    </g>

    {/* Title Typography */}
    <g filter="url(#titleDrop)">
      <text
        x="130"
        y="64"
        fill="#e0f2fe"
        fontSize="16"
        fontWeight="700"
        letterSpacing="4.5"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        PETUALANGAN EDUKASI FANTASI
      </text>
      <text
        x="128"
        y="112"
        fill="url(#goldTitleGrad)"
        fontSize="44"
        fontWeight="800"
        letterSpacing="2"
        fontFamily="Cinzel, Georgia, serif"
      >
        LANDS of NUMERIA
      </text>
      <line x1="130" y1="128" x2="595" y2="128" stroke="url(#cyanRuneGrad)" strokeWidth="2" strokeOpacity="0.7" />
      <text
        x="130"
        y="162"
        fill="#f8fafc"
        fontSize="24"
        fontWeight="700"
        letterSpacing="3"
        fontFamily="Cinzel, Georgia, serif"
      >
        MATH MONSTER ADVENTURE
      </text>
    </g>
  </svg>
);

export const HeroPortraitSvg: React.FC<{ heroId: HeroId; className?: string }> = ({
  heroId,
  className = 'w-16 h-16',
}) => {
  const uid = useId().replace(/:/g, '');
  const clipId = `hero-clip-${uid}`;
  const skinId = `hero-skin-${uid}`;
  const metalId = `hero-metal-${uid}`;
  const accentId = `hero-accent-${uid}`;
  const bgId = `hero-bg-${uid}`;
  const rimId = `hero-rim-${uid}`;

  if (heroId === 'ksatria') {
    return (
      <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
        <defs>
          <clipPath id={clipId}>
            <circle cx="60" cy="60" r="52" />
          </clipPath>
          <radialGradient id={bgId} cx="38%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#1e40af" />
            <stop offset="58%" stopColor="#0f172a" />
            <stop offset="100%" stopColor="#020617" />
          </radialGradient>
          <linearGradient id={metalId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="32%" stopColor="#cbd5e1" />
            <stop offset="68%" stopColor="#64748b" />
            <stop offset="100%" stopColor="#1e293b" />
          </linearGradient>
          <linearGradient id={skinId} x1="25%" y1="15%" x2="80%" y2="90%">
            <stop offset="0%" stopColor="#fde6cc" />
            <stop offset="55%" stopColor="#eeb382" />
            <stop offset="100%" stopColor="#b87246" />
          </linearGradient>
          <linearGradient id={accentId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="45%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#92400e" />
          </linearGradient>
          <linearGradient id={rimId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#2563eb" />
            <stop offset="100%" stopColor="#1e3a8a" />
          </linearGradient>
        </defs>
        <circle cx="60" cy="60" r="55" fill={`url(#${bgId})`} stroke={`url(#${accentId})`} strokeWidth="4" />
        <g clipPath={`url(#${clipId})`}>
          {/* Flowing Royal Cape behind shoulders */}
          <path d="M12 116 C18 72 94 72 106 116 Z" fill={`url(#${rimId})`} />
          <path d="M20 114 C26 84 44 82 48 114" fill="none" stroke="#60a5fa" strokeWidth="1.5" strokeOpacity="0.45" />
          {/* Gleaming Steel Knight Broadsword gripped in right gauntlet */}
          <g transform="translate(94, 65) rotate(10)">
            <polygon points="-4.5,-54 0,-66 4.5,-54 4.5,0 -4.5,0" fill={`url(#${metalId})`} stroke="#1e293b" strokeWidth="1.2" />
            <polygon points="0,-62 3.8,-52 3.8,-2 0,-2" fill="#ffffff" fillOpacity="0.35" />
            <line x1="0" y1="-52" x2="0" y2="-4" stroke="#475569" strokeWidth="1" />
            <path d="M-12 -1 Q0 -6 12 -1 L10 3.5 Q0 0 -10 3.5 Z" fill={`url(#${accentId})`} />
            <rect x="-2.4" y="3.5" width="4.8" height="12" fill="#451a03" />
            <circle cx="0" cy="17.5" r="3.8" fill={`url(#${accentId})`} />
            {/* Steel Gauntlet naturally gripping hilt */}
            <rect x="-5.5" y="4" width="11" height="8" rx="3" fill={`url(#${metalId})`} stroke="#1e293b" strokeWidth="1.1" />
          </g>
          {/* Sculpted High-Metalness Breastplate & Gold-Trimmed Pauldrons */}
          <path d="M21 116 L28 75 L56 67 L84 75 L91 116 Z" fill={`url(#${metalId})`} stroke="#1e293b" strokeWidth="1.5" />
          <path d="M35 76 L56 71 L56 114 L32 114 Z" fill="#ffffff" fillOpacity="0.16" />
          <path d="M56 70 L56 114" stroke="#334155" strokeWidth="1.5" />
          <path d="M43 85 L56 91 L69 85" fill="none" stroke={`url(#${accentId})`} strokeWidth="2.4" strokeLinecap="round" />
          <ellipse cx="27" cy="78" rx="14" ry="8.5" transform="rotate(-14 27 78)" fill={`url(#${metalId})`} stroke="#f59e0b" strokeWidth="1.9" />
          <ellipse cx="85" cy="78" rx="14" ry="8.5" transform="rotate(14 85 78)" fill={`url(#${metalId})`} stroke="#f59e0b" strokeWidth="1.9" />
          {/* Neck & Gorget */}
          <rect x="48" y="60" width="16" height="14" rx="4" fill="#b87246" />
          <path d="M44 68 Q56 74 68 68" fill="none" stroke="#f59e0b" strokeWidth="2" />
          {/* Sculpted Male Face (Chiseled Jaw, Cheekbones, Nose, Detailed Eyes) */}
          <path d="M39 38 C39 23 73 23 73 38 L71 56 C70 63.5 63 67.5 56 67.5 C49 67.5 42 63.5 41 56 Z" fill={`url(#${skinId})`} stroke="#7c2d12" strokeWidth="1.1" />
          <path d="M41 37 C46 30 66 30 71 37 C66 28 46 28 41 37 Z" fill="#3f2111" />
          {/* Determined Brows */}
          <path d="M43.5 43.2 L52.5 45.2 M68.5 43.2 L59.5 45.2" stroke="#3f2111" strokeWidth="2.5" strokeLinecap="round" />
          {/* Dimensional Eyes with Iris Gradient & Specular Catchlights */}
          <ellipse cx="48.5" cy="48.6" rx="3.6" ry="2.4" fill="#ffffff" stroke="#334155" strokeWidth="0.6" />
          <circle cx="49" cy="48.6" r="2.1" fill="#1d4ed8" />
          <circle cx="49" cy="48.6" r="1.05" fill="#020617" />
          <circle cx="48" cy="47.7" r="0.7" fill="#ffffff" />
          <circle cx="50.1" cy="49.5" r="0.35" fill="#93c5fd" />
          <ellipse cx="63.5" cy="48.6" rx="3.6" ry="2.4" fill="#ffffff" stroke="#334155" strokeWidth="0.6" />
          <circle cx="64" cy="48.6" r="2.1" fill="#1d4ed8" />
          <circle cx="64" cy="48.6" r="1.05" fill="#020617" />
          <circle cx="63" cy="47.7" r="0.7" fill="#ffffff" />
          <circle cx="65.1" cy="49.5" r="0.35" fill="#93c5fd" />
          {/* Nose Bridge & Confident Mouth */}
          <path d="M56 46.5 L57.6 54.2 Q56 55.8 53.8 54.6" fill="none" stroke="#9a3412" strokeWidth="1.2" strokeOpacity="0.65" />
          <path d="M50.8 59.8 Q56 61.6 61.2 59.8" fill="none" stroke="#9a3412" strokeWidth="1.6" strokeLinecap="round" />
          {/* Open Plumed Knight Helm */}
          <path d="M52 10 C39 5 32 16 38 25 L57 25 C55 18 55 13 52 10 Z" fill={`url(#${accentId})`} stroke="#92400e" strokeWidth="1" />
          <path d="M36 44 C35 19 77 19 76 44 L73 42 L70 63 L64.5 63 L66 37 L46 37 L47.5 63 L42 63 L39 42 Z" fill={`url(#${metalId})`} stroke="#1e293b" strokeWidth="1.5" />
          <path d="M46 37 L66 37" stroke="#fbbf24" strokeWidth="2.2" />
          <path d="M56 21 L56 36" stroke="#ffffff" strokeWidth="1.6" strokeOpacity="0.6" />
        </g>
      </svg>
    );
  }

  if (heroId === 'penyihir') {
    return (
      <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
        <defs>
          <clipPath id={clipId}>
            <circle cx="60" cy="60" r="52" />
          </clipPath>
          <radialGradient id={bgId} cx="45%" cy="32%" r="72%">
            <stop offset="0%" stopColor="#6b21a8" />
            <stop offset="60%" stopColor="#2e1065" />
            <stop offset="100%" stopColor="#090418" />
          </radialGradient>
          <linearGradient id={skinId} x1="25%" y1="15%" x2="80%" y2="90%">
            <stop offset="0%" stopColor="#fff3ea" />
            <stop offset="55%" stopColor="#fbd3b6" />
            <stop offset="100%" stopColor="#cf916c" />
          </linearGradient>
          <linearGradient id={accentId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#8b5cf6" />
            <stop offset="55%" stopColor="#5b21b6" />
            <stop offset="100%" stopColor="#1e1b4b" />
          </linearGradient>
          <radialGradient id={metalId} cx="35%" cy="30%" r="65%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="35%" stopColor="#67e8f9" />
            <stop offset="78%" stopColor="#0891b2" />
            <stop offset="100%" stopColor="#164e63" />
          </radialGradient>
        </defs>
        <circle cx="60" cy="60" r="55" fill={`url(#${bgId})`} stroke="#22d3ee" strokeWidth="4" />
        <g clipPath={`url(#${clipId})`}>
          {/* Soft Floating Arcane Particles */}
          <circle cx="24" cy="40" r="2.2" fill="#67e8f9" fillOpacity="0.85" />
          <circle cx="30" cy="26" r="1.4" fill="#f0abfc" fillOpacity="0.85" />
          <circle cx="84" cy="20" r="1.8" fill="#fde047" fillOpacity="0.85" />
          {/* Layered Wavy Long Female Hair */}
          <path d="M34 40 C20 62 18 92 24 116 L88 116 C94 92 92 62 79 40 Z" fill="#3b0764" />
          <path d="M33 48 C25 66 26 90 31 112 M81 48 C88 66 87 90 82 112" stroke="#c084fc" strokeWidth="2.4" fill="none" strokeOpacity="0.6" />
          {/* Layered Silk Purple Mage Robe */}
          <path d="M28 116 C33 75 81 75 86 116 Z" fill={`url(#${accentId})`} stroke="#1e1b4b" strokeWidth="1.5" />
          <path d="M48 77 L57 100 L66 77 Z" fill="#0e7490" />
          <path d="M46 77 L57 101 L68 77" fill="none" stroke="#fbbf24" strokeWidth="1.8" />
          {/* Neck */}
          <rect x="51" y="61" width="12" height="14" rx="4" fill="#cf916c" />
          {/* Feminine Sculpted Face */}
          <path d="M41 44 C41 31 73 31 73 44 C73 57 66 66.5 57 66.5 C48 66.5 41 57 41 44 Z" fill={`url(#${skinId})`} stroke="#9a3412" strokeWidth="1" strokeOpacity="0.45" />
          {/* Side Wavy Locks Framing Cheeks */}
          <path d="M40 42 Q47 38 57 42 Q67 38 74 42 Q71 31 57 31 Q43 31 40 42 Z" fill="#4c1d95" />
          <path d="M40 42 Q36 56 41 68 Q45 56 44 43 Z" fill="#4c1d95" />
          <path d="M74 42 Q78 56 73 68 Q69 56 70 43 Z" fill="#4c1d95" />
          {/* Expressive Female Eyes with Lashes, Cyan Iris & Catchlight */}
          <ellipse cx="49.5" cy="49.5" rx="3.6" ry="2.6" fill="#ffffff" />
          <circle cx="50" cy="49.5" r="2.1" fill="#06b6d4" />
          <circle cx="50" cy="49.5" r="1.05" fill="#020617" />
          <circle cx="49" cy="48.6" r="0.75" fill="#ffffff" />
          <path d="M45 47.4 Q49.5 45.4 53.5 47.6" fill="none" stroke="#1e1b4b" strokeWidth="1.5" strokeLinecap="round" />
          <ellipse cx="64.5" cy="49.5" rx="3.6" ry="2.6" fill="#ffffff" />
          <circle cx="65" cy="49.5" r="2.1" fill="#06b6d4" />
          <circle cx="65" cy="49.5" r="1.05" fill="#020617" />
          <circle cx="64" cy="48.6" r="0.75" fill="#ffffff" />
          <path d="M60.5 47.6 Q64.5 45.4 69 47.4" fill="none" stroke="#1e1b4b" strokeWidth="1.5" strokeLinecap="round" />
          <ellipse cx="45.5" cy="54.8" rx="3.2" ry="1.8" fill="#fb7185" fillOpacity="0.28" />
          <ellipse cx="68.5" cy="54.8" rx="3.2" ry="1.8" fill="#fb7185" fillOpacity="0.28" />
          <path d="M53.5 59.5 Q57 62 60.5 59.5" fill="none" stroke="#be123c" strokeWidth="1.6" strokeLinecap="round" />
          {/* Pointed Classic Wizard Hat */}
          <ellipse cx="57" cy="39" rx="32" ry="6.8" fill="#4c1d95" stroke="#22d3ee" strokeWidth="1.5" />
          <path d="M35 39 C39 24 46 13 55 5 C64 13 71 24 79 39 Z" fill={`url(#${accentId})`} stroke="#1e1b4b" strokeWidth="1.3" />
          <rect x="39" y="34" width="36" height="4.8" rx="1.2" fill="#22d3ee" />
          <polygon points="57,18 59,23 64,23 60,26 61.5,31 57,28 52.5,31 54,26 50,23 55,23" fill="#fef08a" />
          {/* Glowing Crystal Staff gripped by mage hand */}
          <line x1="94" y1="38" x2="90" y2="112" stroke="#78350f" strokeWidth="4.6" strokeLinecap="round" />
          <circle cx="92" cy="78" r="5" fill={`url(#${skinId})`} stroke="#9a3412" strokeWidth="0.9" />
          <circle cx="94" cy="33" r="14" fill="#22d3ee" fillOpacity="0.22" />
          <circle cx="94" cy="33" r="10.2" fill={`url(#${metalId})`} stroke="#cffafe" strokeWidth="1.6" />
          <ellipse cx="91" cy="29" rx="3" ry="1.8" transform="rotate(-25 91 29)" fill="#ffffff" fillOpacity="0.8" />
        </g>
      </svg>
    );
  }

  if (heroId === 'penjelajah') {
    return (
      <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
        <defs>
          <clipPath id={clipId}>
            <circle cx="60" cy="60" r="52" />
          </clipPath>
          <radialGradient id={bgId} cx="45%" cy="32%" r="72%">
            <stop offset="0%" stopColor="#047857" />
            <stop offset="62%" stopColor="#022c22" />
            <stop offset="100%" stopColor="#020617" />
          </radialGradient>
          <linearGradient id={skinId} x1="25%" y1="15%" x2="80%" y2="90%">
            <stop offset="0%" stopColor="#fde6cc" />
            <stop offset="56%" stopColor="#eeb382" />
            <stop offset="100%" stopColor="#c47e50" />
          </linearGradient>
          <linearGradient id={accentId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="55%" stopColor="#047857" />
            <stop offset="100%" stopColor="#064e3b" />
          </linearGradient>
        </defs>
        <circle cx="60" cy="60" r="55" fill={`url(#${bgId})`} stroke="#fbbf24" strokeWidth="4" />
        <g clipPath={`url(#${clipId})`}>
          {/* Quiver with fletched arrows behind shoulder */}
          <g transform="translate(25, 62) rotate(-22)">
            <rect x="-6.5" y="-12" width="13" height="36" rx="3" fill="#78350f" stroke="#1e293b" strokeWidth="1.2" />
            <rect x="-4.5" y="-21" width="3" height="10" fill="#fbbf24" />
            <rect x="0" y="-23" width="3" height="12" fill="#f8fafc" />
            <rect x="4" y="-19" width="2.5" height="8" fill="#34d399" />
          </g>
          {/* Tactical Leather & Forest Tunic */}
          <path d="M23 116 C27 74 85 74 89 116 Z" fill={`url(#${accentId})`} stroke="#022c22" strokeWidth="1.5" />
          <path d="M35 77 L68 114" stroke="#78350f" strokeWidth="6" strokeLinecap="round" />
          <rect x="49" y="92" width="6" height="6" rx="1" fill="#fbbf24" />
          {/* Deep Emerald Hood Backdrop */}
          <path d="M30 72 C28 24 84 24 82 72 L72 80 L40 80 Z" fill="#022c22" />
          {/* Feminine Archer Face inside Hood */}
          <path d="M41 50 C41 37 71 37 71 50 C71 62 64 69.5 56 69.5 C48 69.5 41 62 41 50 Z" fill={`url(#${skinId})`} stroke="#7c2d12" strokeWidth="1" strokeOpacity="0.45" />
          {/* Auburn Hair Locks */}
          <path d="M40 48 Q48 40 56 44 Q64 40 72 48 Q69 37 56 37 Q43 37 40 48 Z" fill="#b45309" />
          <path d="M39 50 Q37 60 41 68" stroke="#b45309" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <path d="M73 50 Q75 60 71 68" stroke="#b45309" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          {/* Keen Hazel Eyes with Catchlights */}
          <ellipse cx="49" cy="54" rx="3.4" ry="2.3" fill="#ffffff" />
          <circle cx="49.5" cy="54" r="2" fill="#d97706" />
          <circle cx="49.5" cy="54" r="1" fill="#020617" />
          <circle cx="48.6" cy="53.1" r="0.68" fill="#ffffff" />
          <ellipse cx="63" cy="54" rx="3.4" ry="2.3" fill="#ffffff" />
          <circle cx="63.5" cy="54" r="2" fill="#d97706" />
          <circle cx="63.5" cy="54" r="1" fill="#020617" />
          <circle cx="62.6" cy="53.1" r="0.68" fill="#ffffff" />
          <path d="M52.5 63.2 Q56 65.2 59.5 63.2" fill="none" stroke="#be123c" strokeWidth="1.5" strokeLinecap="round" />
          {/* Pointed Forest-Green Hood Framing Face */}
          <path d="M31 74 C23 44 35 20 56 15 C77 20 89 44 81 74 C76 58 70 42 56 40 C42 42 36 58 31 74 Z" fill={`url(#${accentId})`} stroke="#022c22" strokeWidth="1.5" />
          <path d="M44 19 L56 7 L68 19 Z" fill="#10b981" />
          {/* Recurve Wooden Bow, Drawn String & Nocked Arrow */}
          <path d="M84 24 Q107 60 84 97" fill="none" stroke="#b45309" strokeWidth="5.4" strokeLinecap="round" />
          <path d="M84 24 Q107 60 84 97" fill="none" stroke="#fbbf24" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="84" y1="24" x2="77" y2="61" stroke="#e2e8f0" strokeWidth="1.5" />
          <line x1="77" y1="61" x2="84" y2="97" stroke="#e2e8f0" strokeWidth="1.5" />
          <line x1="76" y1="61" x2="104" y2="61" stroke="#fef3c7" strokeWidth="2.5" />
          <polygon points="103,56.5 112,61 103,65.5" fill="#e2e8f0" stroke="#334155" strokeWidth="0.7" />
          {/* Gloved Hand gripping bow */}
          <circle cx="95" cy="61" r="4.2" fill="#78350f" stroke="#1e293b" strokeWidth="1" />
        </g>
      </svg>
    );
  }

  // Penjaga Hutan -> Male Elf with Long Pointed Ears, Golden Hair & Steel Battle Axe
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <defs>
        <clipPath id={clipId}>
          <circle cx="60" cy="60" r="52" />
        </clipPath>
        <radialGradient id={bgId} cx="45%" cy="32%" r="72%">
          <stop offset="0%" stopColor="#3f6212" />
          <stop offset="62%" stopColor="#1a2e05" />
          <stop offset="100%" stopColor="#090f02" />
        </radialGradient>
        <linearGradient id={skinId} x1="25%" y1="15%" x2="80%" y2="90%">
          <stop offset="0%" stopColor="#fde6cc" />
          <stop offset="56%" stopColor="#eeb382" />
          <stop offset="100%" stopColor="#c47e50" />
        </linearGradient>
        <linearGradient id={metalId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="50%" stopColor="#cbd5e1" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <linearGradient id={accentId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="55" fill={`url(#${bgId})`} stroke="#34d399" strokeWidth="4" />
      <g clipPath={`url(#${clipId})`}>
        {/* Woodland Green-Brown Leather Tunic */}
        <path d="M23 116 C27 74 85 74 89 116 Z" fill="#047857" stroke="#022c22" strokeWidth="1.5" />
        <path d="M39 76 L56 98 L73 76" fill="#78350f" stroke="#451a03" strokeWidth="1.2" />
        {/* Neck */}
        <rect x="49" y="61" width="14" height="15" rx="4" fill="#c47e50" />
        {/* Long Pointed Male Elf Ears */}
        <path d="M40 48 Q22 41 10 35 Q23 51 39 56 Z" fill={`url(#${skinId})`} stroke="#7c2d12" strokeWidth="1.2" />
        <path d="M72 48 Q90 41 102 35 Q89 51 73 56 Z" fill={`url(#${skinId})`} stroke="#7c2d12" strokeWidth="1.2" />
        {/* Male Elf Chiseled Face */}
        <path d="M39 44 C39 29 73 29 73 44 C73 59 64 68.5 56 68.5 C48 68.5 39 59 39 44 Z" fill={`url(#${skinId})`} stroke="#7c2d12" strokeWidth="1.1" />
        {/* Swept Golden Elf Hair */}
        <path d="M37 46 C36 20 76 20 75 46 L68 38 L60 44 L52 37 L44 43 Z" fill={`url(#${accentId})`} stroke="#78350f" strokeWidth="1.2" />
        {/* Stern Brows & Emerald Eyes with Catchlights */}
        <path d="M44 46 L52 48 M68 46 L60 48" stroke="#78350f" strokeWidth="2.2" strokeLinecap="round" />
        <ellipse cx="48.5" cy="51.5" rx="3.4" ry="2.3" fill="#ffffff" />
        <circle cx="49" cy="51.5" r="2" fill="#10b981" />
        <circle cx="49" cy="51.5" r="1" fill="#020617" />
        <circle cx="48.1" cy="50.7" r="0.68" fill="#ffffff" />
        <ellipse cx="63.5" cy="51.5" rx="3.4" ry="2.3" fill="#ffffff" />
        <circle cx="64" cy="51.5" r="2" fill="#10b981" />
        <circle cx="64" cy="51.5" r="1" fill="#020617" />
        <circle cx="63.1" cy="50.7" r="0.68" fill="#ffffff" />
        <path d="M51.5 61.2 Q56 62.8 60.5 61.2" fill="none" stroke="#9a3412" strokeWidth="1.5" strokeLinecap="round" />
        {/* Sharp Steel Woodland Battle Axe naturally gripped */}
        <g transform="translate(88, 66) rotate(12)">
          <line x1="0" y1="-44" x2="0" y2="42" stroke="#78350f" strokeWidth="5.2" strokeLinecap="round" />
          <path d="M0,-39 C15,-45 25,-34 23,-17 C15,-10 6,-13 0,-19 Z" fill={`url(#${metalId})`} stroke="#1e293b" strokeWidth="1.4" />
          <path d="M18,-36 C23,-28 22,-20 16,-14" fill="none" stroke="#ffffff" strokeWidth="2" />
          <circle cx="0" cy="8" r="4.6" fill={`url(#${skinId})`} stroke="#7c2d12" strokeWidth="1" />
        </g>
      </g>
    </svg>
  );
};

export const MonsterBadgeSvg: React.FC<{ archetype: MonsterArchetype; className?: string }> = ({
  archetype,
  className = 'w-12 h-12',
}) => {
  const uid = useId().replace(/:/g, '');
  const clipId = `mon-clip-${uid}`;
  const bgId = `mon-bg-${uid}`;
  const g1 = `mon-g1-${uid}`;
  const g2 = `mon-g2-${uid}`;
  const batikId = `mon-batik-${uid}`;

  const isBoss =
    archetype === 'raja_slime' ||
    archetype === 'golem_pecahan' ||
    archetype === 'naga_geometri' ||
    archetype === 'raksasa_aljabar' ||
    archetype === 'penyihir_logika' ||
    archetype === 'raja_matematika';

  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <defs>
        <clipPath id={clipId}>
          <circle cx="60" cy="60" r="52" />
        </clipPath>
        <radialGradient id={bgId} cx="45%" cy="35%" r="72%">
          <stop
            offset="0%"
            stopColor={
              archetype === 'raja_matematika' ? '#1e3a8a' : isBoss ? '#4c0519' : '#1e293b'
            }
          />
          <stop
            offset="70%"
            stopColor={
              archetype === 'raja_matematika' ? '#0f172a' : isBoss ? '#25040d' : '#0f172a'
            }
          />
          <stop offset="100%" stopColor="#020617" />
        </radialGradient>
        <linearGradient id={g1} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop
            offset="0%"
            stopColor={
              archetype === 'penjaga_sudut'
                ? '#4ade80'
                : archetype === 'naga_geometri' || archetype === 'burung_teka_teki'
                ? '#ef4444'
                : archetype === 'slime_angka' || archetype === 'raja_slime'
                ? '#fde047'
                : archetype === 'kelelawar_pecahan'
                ? '#a855f7'
                : archetype === 'golem_pecahan' || archetype === 'serigala_persamaan'
                ? '#cbd5e1'
                : archetype === 'raksasa_aljabar'
                ? '#ffffff'
                : archetype === 'raja_matematika'
                ? '#f8fafc'
                : '#334155'
            }
          />
          <stop
            offset="100%"
            stopColor={
              archetype === 'penjaga_sudut'
                ? '#14532d'
                : archetype === 'naga_geometri' || archetype === 'burung_teka_teki'
                ? '#7f1d1d'
                : archetype === 'slime_angka' || archetype === 'raja_slime'
                ? '#b45309'
                : archetype === 'kelelawar_pecahan'
                ? '#4c1d95'
                : archetype === 'golem_pecahan' || archetype === 'serigala_persamaan'
                ? '#334155'
                : archetype === 'raksasa_aljabar'
                ? '#94a3b8'
                : archetype === 'raja_matematika'
                ? '#cbd5e1'
                : '#020617'
            }
          />
        </linearGradient>
        <linearGradient id={g2} x1="0%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stopColor="#b91c1c" />
          <stop offset="50%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#fef08a" />
        </linearGradient>
        {/* Official PGRI Batik Kusuma Bangsa (black-white-gray) pattern for Raja Matematika */}
        <pattern id={batikId} width="14" height="14" patternUnits="userSpaceOnUse">
          <rect width="14" height="14" fill="#f8fafc" />
          <path d="M7 1 L13 7 L7 13 L1 7 Z" fill="none" stroke="#0f172a" strokeWidth="1.2" />
          <circle cx="7" cy="7" r="2.2" fill="#1e293b" />
          <circle cx="7" cy="7" r="0.8" fill="#f8fafc" />
          <path d="M0 0 L3 3 M14 0 L11 3 M0 14 L3 11 M14 14 L11 11" stroke="#475569" strokeWidth="1" />
        </pattern>
      </defs>

      <circle
        cx="60"
        cy="60"
        r="55"
        fill={`url(#${bgId})`}
        stroke={isBoss ? '#f59e0b' : '#38bdf8'}
        strokeWidth="4"
      />

      <g clipPath={`url(#${clipId})`}>
        {/* Slime Angka -> Macan tutul kekar berekor api */}
        {archetype === 'slime_angka' && (
          <g>
            {/* Long leopard tail with blazing flame tip */}
            <path d="M74 82 Q103 73 96 44" fill="none" stroke="#f59e0b" strokeWidth="6.2" strokeLinecap="round" />
            <path d="M87 46 Q85 26 97 15 Q109 28 103 48 Z" fill={`url(#${g2})`} />
            <path d="M92 43 Q93 31 97 24 Q101 32 99 44 Z" fill="#fef9c3" />
            <ellipse cx="52" cy="80" rx="26" ry="15" fill={`url(#${g1})`} stroke="#451a03" strokeWidth="1.4" />
            {/* Natural Leopard Rosettes */}
            <circle cx="40" cy="76" r="3.6" fill="#92400e" stroke="#291002" strokeWidth="1.9" />
            <circle cx="55" cy="83" r="3.6" fill="#92400e" stroke="#291002" strokeWidth="1.9" />
            <circle cx="67" cy="75" r="3.6" fill="#92400e" stroke="#291002" strokeWidth="1.9" />
            {/* Head & Rounded Ears */}
            <ellipse cx="35" cy="36" rx="5.5" ry="6.5" fill="#d97706" stroke="#451a03" strokeWidth="1.3" />
            <ellipse cx="65" cy="36" rx="5.5" ry="6.5" fill="#d97706" stroke="#451a03" strokeWidth="1.3" />
            <ellipse cx="50" cy="52" rx="18.5" ry="16.5" fill={`url(#${g1})`} stroke="#451a03" strokeWidth="1.4" />
            <ellipse cx="50" cy="58.5" rx="9.5" ry="6.5" fill="#fef3c7" />
            {/* Fierce Cat Eyes with Specular Shine */}
            <ellipse cx="43" cy="48.5" rx="3.3" ry="2.4" fill="#fef08a" stroke="#451a03" strokeWidth="0.8" />
            <ellipse cx="43" cy="48.5" rx="0.95" ry="2.2" fill="#0f172a" />
            <circle cx="42.1" cy="47.7" r="0.6" fill="#ffffff" />
            <ellipse cx="57" cy="48.5" rx="3.3" ry="2.4" fill="#fef08a" stroke="#451a03" strokeWidth="0.8" />
            <ellipse cx="57" cy="48.5" rx="0.95" ry="2.2" fill="#0f172a" />
            <circle cx="56.1" cy="47.7" r="0.6" fill="#ffffff" />
            <polygon points="47,55 53,55 50,59.5" fill="#451a03" />
          </g>
        )}

        {/* Raja Slime -> Singa perkasa bersurai api berlapis */}
        {archetype === 'raja_slime' && (
          <g>
            {/* Outer Blazing Flame Mane */}
            <path
              d="M60,10 L69,25 L86,17 L81,36 L100,42 L85,57 L97,75 L77,77 L72,96 L60,83 L48,96 L43,77 L23,75 L35,57 L20,42 L39,36 L34,17 L51,25 Z"
              fill={`url(#${g2})`}
              stroke="#fde047"
              strokeWidth="1.6"
            />
            {/* Inner Gold Flame Crest */}
            <circle cx="60" cy="57" r="24" fill="#f97316" fillOpacity="0.6" />
            <circle cx="60" cy="58" r="21.5" fill={`url(#${g1})`} stroke="#78350f" strokeWidth="1.5" />
            <ellipse cx="60" cy="66" rx="11.5" ry="7.5" fill="#fef3c7" />
            <ellipse cx="51" cy="53.5" rx="3.6" ry="2.6" fill="#fef08a" stroke="#78350f" strokeWidth="0.7" />
            <circle cx="51" cy="53.5" r="1.5" fill="#0f172a" />
            <circle cx="50.1" cy="52.7" r="0.65" fill="#ffffff" />
            <ellipse cx="69" cy="53.5" rx="3.6" ry="2.6" fill="#fef08a" stroke="#78350f" strokeWidth="0.7" />
            <circle cx="69" cy="53.5" r="1.5" fill="#0f172a" />
            <circle cx="68.1" cy="52.7" r="0.65" fill="#ffffff" />
            <polygon points="56,61 64,61 60,65.5" fill="#78350f" />
            {/* Roaring Fanged Jaw */}
            <path d="M51 69 Q60 76 69 69 Z" fill="#450a0a" />
            <polygon points="52.5,68.5 55,76.5 57.5,68.5" fill="#ffffff" />
            <polygon points="62.5,68.5 65,76.5 67.5,68.5" fill="#ffffff" />
          </g>
        )}

        {/* Kelelawar Pecahan -> Kelelawar ungu terbang bertaring panjang */}
        {archetype === 'kelelawar_pecahan' && (
          <g>
            {/* Membrane Bat Wings with Bone Ribs */}
            <path d="M46 56 L8 31 L18 71 L34 61 L46 68 Z" fill="#6b21a8" stroke="#1e1b4b" strokeWidth="1.5" />
            <path d="M44 57 L14 40 M42 60 L21 63" stroke="#3b0764" strokeWidth="1.4" />
            <path d="M74 56 L112 31 L102 71 L86 61 L74 68 Z" fill="#6b21a8" stroke="#1e1b4b" strokeWidth="1.5" />
            <path d="M76 57 L106 40 M78 60 L99 63" stroke="#3b0764" strokeWidth="1.4" />
            {/* Wide Bat Ears */}
            <polygon points="44,40 36,15 54,35" fill="#9333ea" stroke="#1e1b4b" strokeWidth="1.3" />
            <polygon points="44,37 40,21 51,34" fill="#d8b4fe" fillOpacity="0.45" />
            <polygon points="76,40 84,15 66,35" fill="#9333ea" stroke="#1e1b4b" strokeWidth="1.3" />
            <polygon points="76,37 80,21 69,34" fill="#d8b4fe" fillOpacity="0.45" />
            <ellipse cx="60" cy="58" rx="18" ry="22" fill={`url(#${g1})`} stroke="#1e1b4b" strokeWidth="1.5" />
            <ellipse cx="52" cy="51" rx="3.7" ry="2.8" fill="#fef08a" />
            <ellipse cx="52" cy="51" rx="1" ry="2.3" fill="#0f172a" />
            <circle cx="51" cy="50" r="0.65" fill="#ffffff" />
            <ellipse cx="68" cy="51" rx="3.7" ry="2.8" fill="#fef08a" />
            <ellipse cx="68" cy="51" rx="1" ry="2.3" fill="#0f172a" />
            <circle cx="67" cy="50" r="0.65" fill="#ffffff" />
            {/* Prominent Long White Fangs */}
            <path d="M47 63 A13 8 0 0 0 73 63 Z" fill="#1e1b4b" />
            <polygon points="49.5,63 53,82 56.5,63" fill="#ffffff" />
            <polygon points="63.5,63 67,82 70.5,63" fill="#ffffff" />
          </g>
        )}

        {/* Golem Pecahan -> Manusia batu granit retak dengan inti rune bercahaya */}
        {archetype === 'golem_pecahan' && (
          <g>
            <path d="M30 53 L90 53 L81 102 L39 102 Z" fill={`url(#${g1})`} stroke="#0f172a" strokeWidth="1.7" />
            <rect x="16" y="55" width="15" height="38" rx="4" fill="#475569" stroke="#0f172a" strokeWidth="1.5" />
            <rect x="89" y="55" width="15" height="38" rx="4" fill="#475569" stroke="#0f172a" strokeWidth="1.5" />
            <polygon points="44,24 76,24 79,52 41,52" fill={`url(#${g1})`} stroke="#0f172a" strokeWidth="1.7" />
            {/* Glowing Rune Eyes */}
            <ellipse cx="52" cy="39" rx="4.2" ry="2.6" fill="#38bdf8" />
            <ellipse cx="52" cy="39" rx="2" ry="1.2" fill="#e0f2fe" />
            <ellipse cx="68" cy="39" rx="4.2" ry="2.6" fill="#38bdf8" />
            <ellipse cx="68" cy="39" rx="2" ry="1.2" fill="#e0f2fe" />
            {/* Cracked Granite Rune Fissures & Core */}
            <path d="M40 65 L58 76 L48 95 M78 63 L64 75 L73 92" stroke="#38bdf8" strokeWidth="2.3" fill="none" strokeLinecap="round" />
            <circle cx="60" cy="76" r="8.5" fill="#0284c7" fillOpacity="0.45" />
            <polygon points="60,68 67,76 60,84 53,76" fill="#7dd3fc" stroke="#ffffff" strokeWidth="1" />
          </g>
        )}

        {/* Penjaga Sudut -> Ular kobra besar hijau kuning bertaring & lidah bercabang */}
        {archetype === 'penjaga_sudut' && (
          <g>
            <ellipse cx="60" cy="93" rx="35" ry="11.5" fill="#15803d" stroke="#052e16" strokeWidth="1.6" />
            {/* Flared Cobra Hood */}
            <path d="M36 88 C19 48 30 22 60 22 C90 22 101 48 84 88 Z" fill={`url(#${g1})`} stroke="#052e16" strokeWidth="1.7" />
            {/* Yellow Textured Ventral Scales */}
            <path d="M48 87 L52 38 L68 38 L72 87 Z" fill="#facc15" />
            <path d="M51 48 L69 48 M50 58 L70 58 M49 68 L71 68 M48 78 L72 78" stroke="#a16207" strokeWidth="1.7" />
            <ellipse cx="60" cy="35" rx="15.5" ry="11.5" fill="#16a34a" stroke="#052e16" strokeWidth="1.5" />
            {/* Vertical-Slit Viper Eyes */}
            <ellipse cx="53" cy="34.5" rx="3.4" ry="2.5" fill="#fef08a" stroke="#052e16" strokeWidth="0.7" />
            <rect x="52.3" y="32" width="1.4" height="5" fill="#052e16" />
            <circle cx="52" cy="33.5" r="0.6" fill="#ffffff" />
            <ellipse cx="67" cy="34.5" rx="3.4" ry="2.5" fill="#fef08a" stroke="#052e16" strokeWidth="0.7" />
            <rect x="66.3" y="32" width="1.4" height="5" fill="#052e16" />
            <circle cx="66" cy="33.5" r="0.6" fill="#ffffff" />
            {/* Twin Fangs & Forked Red Tongue */}
            <polygon points="54,43 55.5,49 57,43" fill="#ffffff" />
            <polygon points="63,43 64.5,49 66,43" fill="#ffffff" />
            <path d="M60 45 L60 57 L55.5 62 M60 57 L64.5 62" stroke="#ef4444" strokeWidth="2.3" fill="none" strokeLinecap="round" />
          </g>
        )}

        {/* Naga Geometri -> Naga merah besar berkaki 4, bersayap 2, perut emas */}
        {archetype === 'naga_geometri' && (
          <g>
            {/* Boned Membrane Wings */}
            <path d="M48 52 L11 20 L23 63 L38 56 Z" fill="#991b1b" stroke="#450a0a" strokeWidth="1.5" />
            <path d="M46 51 L17 31 M44 54 L23 51" stroke="#450a0a" strokeWidth="1.3" />
            <path d="M72 52 L109 20 L97 63 L82 56 Z" fill="#991b1b" stroke="#450a0a" strokeWidth="1.5" />
            <path d="M74 51 L103 31 M76 54 L97 51" stroke="#450a0a" strokeWidth="1.3" />
            <ellipse cx="60" cy="68" rx="26.5" ry="17.5" fill={`url(#${g1})`} stroke="#450a0a" strokeWidth="1.6" />
            <ellipse cx="60" cy="75" rx="17.5" ry="7.5" fill="#fbbf24" />
            <path d="M46 73 L74 73 M48 77 L72 77" stroke="#b45309" strokeWidth="1.2" />
            {/* 4 Sturdy Dragon Legs */}
            <rect x="36" y="80" width="7.5" height="17" rx="2" fill="#991b1b" stroke="#450a0a" strokeWidth="1" />
            <rect x="48" y="81" width="7.5" height="17" rx="2" fill="#991b1b" stroke="#450a0a" strokeWidth="1" />
            <rect x="64.5" y="81" width="7.5" height="17" rx="2" fill="#991b1b" stroke="#450a0a" strokeWidth="1" />
            <rect x="76.5" y="80" width="7.5" height="17" rx="2" fill="#991b1b" stroke="#450a0a" strokeWidth="1" />
            {/* Horns & Sculpted Dragon Head */}
            <polygon points="48,32 36,12 54,28" fill="#fbbf24" stroke="#78350f" strokeWidth="1" />
            <polygon points="72,32 84,12 66,28" fill="#fbbf24" stroke="#78350f" strokeWidth="1" />
            <ellipse cx="60" cy="42" rx="15.5" ry="12.5" fill={`url(#${g1})`} stroke="#450a0a" strokeWidth="1.5" />
            <ellipse cx="53" cy="40" rx="3.2" ry="2.3" fill="#fef08a" />
            <ellipse cx="53" cy="40" rx="0.95" ry="2.1" fill="#0f172a" />
            <circle cx="52.2" cy="39.2" r="0.6" fill="#ffffff" />
            <ellipse cx="67" cy="40" rx="3.2" ry="2.3" fill="#fef08a" />
            <ellipse cx="67" cy="40" rx="0.95" ry="2.1" fill="#0f172a" />
            <circle cx="66.2" cy="39.2" r="0.6" fill="#ffffff" />
          </g>
        )}

        {/* Serigala Persamaan -> Serigala abu-abu berselimut salju, taring & cakar tajam */}
        {archetype === 'serigala_persamaan' && (
          <g>
            <ellipse cx="64" cy="76" rx="26.5" ry="15.5" fill={`url(#${g1})`} stroke="#1e293b" strokeWidth="1.5" />
            {/* Sculpted Snow Mantle on Back & Crown */}
            <path d="M39 66 Q64 54 89 68 Q70 75 39 66 Z" fill="#f8fafc" />
            {/* Sharp White Claws */}
            <polygon points="40,94 35,103 44,96" fill="#ffffff" />
            <polygon points="74,94 69,103 78,96" fill="#ffffff" />
            <polygon points="36,36 32,14 48,32" fill="#64748b" stroke="#1e293b" strokeWidth="1.3" />
            <polygon points="56,34 66,14 69,36" fill="#64748b" stroke="#1e293b" strokeWidth="1.3" />
            <ellipse cx="50" cy="49" rx="17.5" ry="15.5" fill={`url(#${g1})`} stroke="#1e293b" strokeWidth="1.5" />
            <path d="M38 38 Q50 32 62 38 Q50 42 38 38 Z" fill="#f8fafc" />
            <ellipse cx="44" cy="45.5" rx="3.3" ry="2.3" fill="#e0f2fe" />
            <circle cx="44" cy="45.5" r="1.5" fill="#0284c7" />
            <circle cx="43.2" cy="44.7" r="0.6" fill="#ffffff" />
            <ellipse cx="56" cy="45.5" rx="3.3" ry="2.3" fill="#e0f2fe" />
            <circle cx="56" cy="45.5" r="1.5" fill="#0284c7" />
            <circle cx="55.2" cy="44.7" r="0.6" fill="#ffffff" />
            <polygon points="43,60 46,69 49,60" fill="#ffffff" />
            <polygon points="52,60 55,69 58,60" fill="#ffffff" />
          </g>
        )}

        {/* Raksasa Aljabar -> Manusia besar berjubah salju putih & tongkat es */}
        {archetype === 'raksasa_aljabar' && (
          <g>
            <path d="M28 100 L41 46 L75 46 L88 100 Z" fill={`url(#${g1})`} stroke="#38bdf8" strokeWidth="1.8" />
            <rect x="52" y="46" width="12" height="54" fill="#0284c7" />
            <ellipse cx="58" cy="48" rx="22" ry="6.5" fill="#ffffff" stroke="#bae6fd" strokeWidth="1.2" />
            <circle cx="58" cy="35" r="13.5" fill="#e2a87c" stroke="#1e293b" strokeWidth="1.3" />
            <path d="M45 39 L58 62 L71 39 Z" fill="#ffffff" />
            <circle cx="53" cy="33.5" r="2.2" fill="#0284c7" />
            <circle cx="52.3" cy="32.8" r="0.65" fill="#ffffff" />
            <circle cx="63" cy="33.5" r="2.2" fill="#0284c7" />
            <circle cx="62.3" cy="32.8" r="0.65" fill="#ffffff" />
            {/* Ice Crystal Staff + Swirling Snowflakes */}
            <line x1="92" y1="27" x2="92" y2="100" stroke="#38bdf8" strokeWidth="4.2" strokeLinecap="round" />
            <polygon points="92,14 99,24 92,34 85,24" fill="#bae6fd" stroke="#ffffff" strokeWidth="1.4" />
            <circle cx="26" cy="34" r="2.4" fill="#ffffff" />
            <circle cx="33" cy="52" r="1.6" fill="#bae6fd" />
            <circle cx="99" cy="48" r="2.2" fill="#ffffff" />
          </g>
        )}

        {/* Burung Teka-Teki -> Burung phoenix merah berekor api */}
        {archetype === 'burung_teka_teki' && (
          <g>
            <path d="M64 74 Q94 86 105 56 Q89 63 85 45 Q74 59 63 68" fill={`url(#${g2})`} stroke="#fde047" strokeWidth="1.4" />
            <path d="M44 54 L12 28 L31 66 Z" fill="#dc2626" stroke="#450a0a" strokeWidth="1.4" />
            <path d="M40 53 L19 37 M37 58 L24 53" stroke="#fbbf24" strokeWidth="1.3" />
            <path d="M72 54 L100 28 L81 66 Z" fill="#dc2626" stroke="#450a0a" strokeWidth="1.4" />
            <path d="M76 53 L93 37 M79 58 L88 53" stroke="#fbbf24" strokeWidth="1.3" />
            <ellipse cx="56" cy="62" rx="15.5" ry="20.5" fill={`url(#${g1})`} stroke="#450a0a" strokeWidth="1.4" />
            <circle cx="54" cy="38" r="11.5" fill="#dc2626" stroke="#450a0a" strokeWidth="1.4" />
            <path d="M51 28 L65 12 L67 30 Z" fill="#fbbf24" />
            <polygon points="43,38 27,43.5 43,46.5" fill="#fbbf24" stroke="#92400e" strokeWidth="0.9" />
            <circle cx="50" cy="37" r="2.7" fill="#fef08a" />
            <circle cx="50" cy="37" r="1.2" fill="#0f172a" />
            <circle cx="49.2" cy="36.2" r="0.6" fill="#ffffff" />
          </g>
        )}

        {/* Penyihir Logika -> Penyihir jubah hitam bertopi runcing & tongkat kristal ungu */}
        {archetype === 'penyihir_logika' && (
          <g>
            <path d="M29 100 L43 48 L73 48 L87 100 Z" fill={`url(#${g1})`} stroke="#a855f7" strokeWidth="1.8" />
            <circle cx="58" cy="43" r="11.5" fill="#cbd5e1" stroke="#0f172a" strokeWidth="1.3" />
            <ellipse cx="58" cy="35" rx="23" ry="5.2" fill="#020617" stroke="#a855f7" strokeWidth="1.6" />
            <polygon points="41,35 75,35 58,10" fill="#020617" stroke="#a855f7" strokeWidth="1.6" />
            <circle cx="53.5" cy="42.5" r="2.5" fill="#c084fc" />
            <circle cx="53.5" cy="42.5" r="1" fill="#ffffff" />
            <circle cx="62.5" cy="42.5" r="2.5" fill="#c084fc" />
            <circle cx="62.5" cy="42.5" r="1" fill="#ffffff" />
            {/* Dark Staff with Deep-Glowing Purple Crystal */}
            <line x1="92" y1="34" x2="88" y2="100" stroke="#475569" strokeWidth="4.2" strokeLinecap="round" />
            <circle cx="92" cy="31" r="11" fill="#a855f7" fillOpacity="0.28" />
            <polygon points="92,19 99,31 92,41 85,31" fill="#c084fc" stroke="#ffffff" strokeWidth="1.3" />
          </g>
        )}

        {/* Raja Matematika -> Guru pria berwibawa berbatik PGRI, berkopiah hitam, tongkat penunjuk & angka 0-9 */}
        {archetype === 'raja_matematika' && (
          <g>
            {/* Orbiting Glowing 0–9 Numerals Arc Overhead */}
            <g fill="#fef08a" fontFamily="Plus Jakarta Sans, sans-serif" fontWeight="800" fontSize="9.5" textAnchor="middle">
              <text x="19" y="45">0</text>
              <text x="24" y="32">1</text>
              <text x="34" y="22">2</text>
              <text x="46" y="16">3</text>
              <text x="58" y="14">4</text>
              <text x="70" y="16">5</text>
              <text x="82" y="22">6</text>
              <text x="92" y="32">7</text>
              <text x="98" y="44">8</text>
              <text x="102" y="57">9</text>
            </g>
            {/* Official PGRI Batik Shirt (Kusuma Bangsa Black-White-Gray Motif) */}
            <path d="M22 116 C25 74 91 74 94 116 Z" fill={`url(#${batikId})`} stroke="#0f172a" strokeWidth="1.6" />
            {/* Shirt Collar & Center Button Placket */}
            <path d="M47 72 L58 84 L69 72" fill="none" stroke="#0f172a" strokeWidth="2.2" strokeLinejoin="round" />
            <line x1="58" y1="83" x2="58" y2="115" stroke="#0f172a" strokeWidth="1.8" />
            <circle cx="58" cy="91" r="1.4" fill="#1e293b" />
            <circle cx="58" cy="100" r="1.4" fill="#1e293b" />
            {/* Neck */}
            <rect x="51" y="61" width="14" height="14" rx="4" fill="#c78b5e" />
            {/* Authoritative Male Teacher Face */}
            <path d="M42 46 C42 33 74 33 74 46 C74 60 66 68 58 68 C50 68 42 60 42 46 Z" fill="#f1bc92" stroke="#7c2d12" strokeWidth="1.1" />
            {/* Neat Dark Hair at Temples */}
            <path d="M41 44 L43 52 L45 45 Z M75 44 L73 52 L71 45 Z" fill="#1e293b" />
            {/* Dignified Brows & Eyes with Specular Highlights */}
            <path d="M46 46.5 L54 47.5 M70 46.5 L62 47.5" stroke="#1e293b" strokeWidth="2" strokeLinecap="round" />
            <ellipse cx="50.5" cy="51" rx="3.1" ry="2.1" fill="#ffffff" />
            <circle cx="50.8" cy="51" r="1.6" fill="#1e293b" />
            <circle cx="50.1" cy="50.3" r="0.6" fill="#ffffff" />
            <ellipse cx="65.5" cy="51" rx="3.1" ry="2.1" fill="#ffffff" />
            <circle cx="65.8" cy="51" r="1.6" fill="#1e293b" />
            <circle cx="65.1" cy="50.3" r="0.6" fill="#ffffff" />
            {/* Sleek Academic Eyeglasses */}
            <rect x="46" y="48.2" width="9" height="5.6" rx="1.8" fill="none" stroke="#334155" strokeWidth="1.1" />
            <rect x="61" y="48.2" width="9" height="5.6" rx="1.8" fill="none" stroke="#334155" strokeWidth="1.1" />
            <line x1="55" y1="51" x2="61" y2="51" stroke="#334155" strokeWidth="1.1" />
            {/* Neat Mustache & Calm Smile */}
            <path d="M52.5 59.5 Q58 57.5 63.5 59.5" fill="none" stroke="#1e293b" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M54 62.5 Q58 64.5 62 62.5" fill="none" stroke="#7c2d12" strokeWidth="1.3" strokeLinecap="round" />
            {/* Classic Black Velvet Kopiah / Peci */}
            <path d="M41 42 L42.5 25 C48 22 68 22 73.5 25 L75 42 C66 39.5 50 39.5 41 42 Z" fill="#0f172a" stroke="#334155" strokeWidth="1.2" />
            <path d="M43 39.5 C51 37.5 65 37.5 73 39.5" fill="none" stroke="#475569" strokeWidth="1" strokeOpacity="0.7" />
            {/* Wooden Pointer Stick naturally gripped in right hand */}
            <line x1="87" y1="98" x2="105" y2="52" stroke="#92400e" strokeWidth="3.2" strokeLinecap="round" />
            <line x1="87" y1="98" x2="105" y2="52" stroke="#d97706" strokeWidth="1.2" strokeLinecap="round" />
            <circle cx="88" cy="94" r="4.6" fill="#f1bc92" stroke="#7c2d12" strokeWidth="1" />
          </g>
        )}
      </g>
    </svg>
  );
};

export const GeometryDiagramSvg: React.FC<{
  type: 'segitiga_siku' | 'persegi_panjang' | 'lingkaran' | 'kubus' | 'sudut';
  data?: Record<string, string | number>;
}> = ({ type, data = {} }) => {
  return (
    <div className="bg-slate-900/90 border border-slate-700 rounded-xl p-3 flex items-center justify-center">
      {type === 'persegi_panjang' && (
        <svg viewBox="0 0 220 110" className="w-48 h-24">
          <rect x="35" y="18" width="140" height="65" fill="#1e3a8a" fillOpacity="0.45" stroke="#38bdf8" strokeWidth="2.5" />
          <text x="105" y="13" textAnchor="middle" fill="#fde047" fontSize="13" fontWeight="700">
            p = {data.p ?? '12 m'}
          </text>
          <text x="184" y="54" textAnchor="start" fill="#34d399" fontSize="13" fontWeight="700">
            l = {data.l ?? '7 m'}
          </text>
        </svg>
      )}
      {type === 'segitiga_siku' && (
        <svg viewBox="0 0 220 120" className="w-48 h-24">
          <polygon points="45,95 45,22 155,95" fill="#312e81" fillOpacity="0.5" stroke="#fbbf24" strokeWidth="2.5" />
          <rect x="45" y="83" width="12" height="12" fill="none" stroke="#38bdf8" strokeWidth="1.8" />
          <text x="26" y="62" textAnchor="end" fill="#34d399" fontSize="12" fontWeight="700">
            {data.tinggi ?? '8 m'}
          </text>
          <text x="100" y="112" textAnchor="middle" fill="#38bdf8" fontSize="12" fontWeight="700">
            {data.alas ?? '6 m'}
          </text>
          <text x="112" y="50" textAnchor="start" fill="#fde047" fontSize="12" fontWeight="700">
            {data.miring ?? '?'}
          </text>
        </svg>
      )}
      {type === 'sudut' && (
        <svg viewBox="0 0 220 115" className="w-48 h-24">
          <polygon points="35,92 185,92 115,20" fill="#7c2d12" fillOpacity="0.4" stroke="#f59e0b" strokeWidth="2.5" />
          <text x="58" y="84" fill="#fde047" fontSize="12" fontWeight="700">{data.a ?? '50°'}</text>
          <text x="148" y="84" fill="#38bdf8" fontSize="12" fontWeight="700">{data.b ?? '60°'}</text>
          <text x="115" y="44" textAnchor="middle" fill="#f8fafc" fontSize="12" fontWeight="700">{data.c ?? '?'}</text>
        </svg>
      )}
      {type === 'kubus' && (
        <svg viewBox="0 0 180 120" className="w-44 h-24">
          <rect x="45" y="38" width="60" height="60" fill="#0f766e" fillOpacity="0.4" stroke="#2dd4bf" strokeWidth="2" />
          <polygon points="45,38 72,18 132,18 105,38" fill="#14b8a6" fillOpacity="0.3" stroke="#2dd4bf" strokeWidth="2" />
          <polygon points="105,38 132,18 132,78 105,98" fill="#0d9488" fillOpacity="0.35" stroke="#2dd4bf" strokeWidth="2" />
          <text x="75" y="112" textAnchor="middle" fill="#fde047" fontSize="12" fontWeight="700">
            s = {data.rusuk ?? '5 cm'}
          </text>
        </svg>
      )}
      {type === 'lingkaran' && (
        <svg viewBox="0 0 180 115" className="w-44 h-24">
          <circle cx="90" cy="58" r="42" fill="#4c1d95" fillOpacity="0.4" stroke="#c084fc" strokeWidth="2.5" />
          <line x1="90" y1="58" x2="132" y2="58" stroke="#fde047" strokeWidth="2.2" />
          <circle cx="90" cy="58" r="3" fill="#fde047" />
          <text x="111" y="51" textAnchor="middle" fill="#fde047" fontSize="12" fontWeight="700">
            r = {data.r ?? '7 cm'}
          </text>
        </svg>
      )}
    </div>
  );
};
