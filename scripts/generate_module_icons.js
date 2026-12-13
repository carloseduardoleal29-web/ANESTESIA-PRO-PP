import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const outputDir = path.resolve('public/icons');
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

const modules = [
  {
    key: 'calc',
    name: 'Calculadoras',
    badge: 'CALC',
    color1: '#064e3b',
    color2: '#022c22',
    accent: '#10b981',
    symbol: `
      <!-- Calculator / Stethoscope Grid -->
      <rect x="54" y="44" width="84" height="96" rx="14" fill="#0f172a" stroke="#10b981" stroke-width="4"/>
      <rect x="66" y="56" width="60" height="24" rx="6" fill="#10b981" fill-opacity="0.2" stroke="#10b981" stroke-width="2"/>
      <circle cx="76" cy="94" r="6" fill="#34d399"/>
      <circle cx="96" cy="94" r="6" fill="#34d399"/>
      <circle cx="116" cy="94" r="6" fill="#34d399"/>
      <circle cx="76" cy="114" r="6" fill="#34d399"/>
      <circle cx="96" cy="114" r="6" fill="#34d399"/>
      <circle cx="116" cy="114" r="6" fill="#f59e0b"/>
    `
  },
  {
    key: 'airway',
    name: 'Vía Aérea',
    badge: 'VÍA AÉREA',
    color1: '#312e81',
    color2: '#1e1b4b',
    accent: '#818cf8',
    symbol: `
      <!-- Lungs & Airway Tube -->
      <path d="M96 44 V90 M96 74 L80 94 M96 74 L112 94" stroke="#818cf8" stroke-width="6" stroke-linecap="round"/>
      <!-- Left Lung -->
      <path d="M78 94 C60 94 52 110 52 124 C52 138 64 142 78 142 C88 142 92 136 92 126 Z" fill="#818cf8" fill-opacity="0.25" stroke="#818cf8" stroke-width="4"/>
      <!-- Right Lung -->
      <path d="M114 94 C132 94 140 110 140 124 C140 138 128 142 114 142 C104 142 100 136 100 126 Z" fill="#818cf8" fill-opacity="0.25" stroke="#818cf8" stroke-width="4"/>
    `
  },
  {
    key: 'preanesthesia',
    name: 'Preanestesia',
    badge: 'PRE-ANEST',
    color1: '#083344',
    color2: '#082f49',
    accent: '#06b6d4',
    symbol: `
      <!-- Clipboard & Check / Stethoscope -->
      <rect x="56" y="44" width="80" height="98" rx="12" fill="#0f172a" stroke="#06b6d4" stroke-width="4"/>
      <rect x="76" y="38" width="40" height="14" rx="4" fill="#06b6d4"/>
      <!-- Checklist Lines with Checks -->
      <path d="M70 70 L78 78 L90 64" stroke="#22d3ee" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      <line x1="96" y1="72" x2="124" y2="72" stroke="#67e8f9" stroke-width="3" stroke-linecap="round"/>
      <path d="M70 94 L78 102 L90 88" stroke="#22d3ee" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      <line x1="96" y1="96" x2="124" y2="96" stroke="#67e8f9" stroke-width="3" stroke-linecap="round"/>
      <!-- Pulse line -->
      <path d="M68 122 L80 122 L86 114 L92 130 L98 120 L104 122 L124 122" stroke="#22d3ee" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    `
  },
  {
    key: 'preeclampsia',
    name: 'Preeclampsia',
    badge: 'ACOG / FIGO',
    color1: '#4c0519',
    color2: '#2a040e',
    accent: '#f43f5e',
    symbol: `
      <!-- Shield with Heart & Cross -->
      <path d="M96 42 L132 54 V96 C132 122 96 142 96 142 C96 142 60 122 60 96 V54 Z" fill="#0f172a" stroke="#f43f5e" stroke-width="4.5"/>
      <!-- Inner Pulse Heart -->
      <path d="M78 84 C74 74 84 66 96 76 C108 66 118 74 114 84 C110 94 96 106 96 106 C96 106 82 94 78 84 Z" fill="#f43f5e" fill-opacity="0.3" stroke="#fb7185" stroke-width="3"/>
      <!-- MgSO4 Cross -->
      <circle cx="96" cy="120" r="4" fill="#f43f5e"/>
    `
  },
  {
    key: 'vademecum',
    name: 'Vademécum',
    badge: 'FARMACOLOGÍA',
    color1: '#134e4a',
    color2: '#042f2e',
    accent: '#14b8a6',
    symbol: `
      <!-- Capsule / Medicine Pill -->
      <rect x="74" y="52" width="44" height="84" rx="22" fill="#0f172a" stroke="#14b8a6" stroke-width="4" transform="rotate(-35 96 94)"/>
      <path d="M74 94 L118 94" stroke="#2dd4bf" stroke-width="4" transform="rotate(-35 96 94)"/>
      <path d="M74 52 C74 40 85 40 96 40 C107 40 118 40 118 52 Z" fill="#14b8a6" fill-opacity="0.4" transform="rotate(-35 96 94)"/>
      <!-- Sparkle -->
      <polygon points="132,60 135,68 143,71 135,74 132,82 129,74 121,71 129,68" fill="#5eead4"/>
    `
  },
  {
    key: 'shock',
    name: 'Índice de Shock',
    badge: 'SHOCK 1:1:1',
    color1: '#451a03',
    color2: '#2e1065',
    accent: '#f59e0b',
    symbol: `
      <!-- Blood Drop + Critical Pulse Alert -->
      <path d="M96 44 C96 44 68 84 68 108 C68 126 80 138 96 138 C112 138 124 126 124 108 C124 84 96 44 96 44 Z" fill="#0f172a" stroke="#f59e0b" stroke-width="4"/>
      <!-- Shock Vital Sign Wave -->
      <path d="M78 110 L86 110 L92 98 L98 122 L104 104 L108 112 L114 110" stroke="#fbbf24" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
    `
  }
];

modules.forEach(m => {
  const svgContent = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="192" height="192" viewBox="0 0 192 192" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg_${m.key}" x1="0" y1="0" x2="192" y2="192" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${m.color1}" />
      <stop offset="50%" stop-color="#090d16" />
      <stop offset="100%" stop-color="${m.color2}" />
    </linearGradient>
    <linearGradient id="border_${m.key}" x1="0" y1="0" x2="192" y2="192" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${m.accent}" />
      <stop offset="50%" stop-color="#334155" />
      <stop offset="100%" stop-color="${m.accent}" />
    </linearGradient>
    <filter id="glow_${m.key}" x="0" y="0" width="192" height="192" filterUnits="userSpaceOnUse">
      <feGaussianBlur stdDeviation="6" result="blur"/>
      <feComposite in="SourceGraphic" in2="blur" operator="over"/>
    </filter>
  </defs>

  <!-- Background Base (Safe Squircle for Maskable Icons) -->
  <rect x="6" y="6" width="180" height="180" rx="42" fill="url(#bg_${m.key})"/>
  <rect x="6" y="6" width="180" height="180" rx="42" stroke="url(#border_${m.key})" stroke-width="3"/>

  <!-- Top App Brand Pill -->
  <rect x="52" y="16" width="88" height="16" rx="8" fill="#0f172a" fill-opacity="0.8" stroke="${m.accent}" stroke-width="1.2"/>
  <text x="96" y="27.5" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="8" font-weight="900" fill="${m.accent}" text-anchor="middle" letter-spacing="1">ANESTESIAPRO</text>

  <!-- Central Medical Graphic -->
  <g filter="url(#glow_${m.key})">
    ${m.symbol}
  </g>

  <!-- Bottom Badge Pill -->
  <rect x="36" y="152" width="120" height="22" rx="11" fill="#0b1329" stroke="${m.accent}" stroke-width="1.8"/>
  <text x="96" y="167" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="9" font-weight="900" fill="#ffffff" text-anchor="middle" letter-spacing="0.5">${m.badge}</text>
</svg>`;

  const svgPath = path.join(outputDir, `shortcut-${m.key}.svg`);
  const png192Path = path.join(outputDir, `shortcut-${m.key}-192.png`);
  const png512Path = path.join(outputDir, `shortcut-${m.key}-512.png`);

  fs.writeFileSync(svgPath, svgContent, 'utf8');

  try {
    execSync(`ffmpeg -y -i "${svgPath}" -vf "scale=192:192" "${png192Path}" 2>/dev/null`);
    execSync(`ffmpeg -y -i "${svgPath}" -vf "scale=512:512" "${png512Path}" 2>/dev/null`);
    console.log(`✓ Generated icon set for: ${m.name}`);
  } catch (err) {
    console.warn(`Could not run ffmpeg for ${m.key}:`, err.message);
  }
});

console.log('Finished module icons generation.');
