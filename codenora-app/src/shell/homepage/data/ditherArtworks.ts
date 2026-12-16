/**
 * Local deterministic SVG data-URI visual artworks for DitherVeil.
 * Eliminates external CORS/network dependency while providing rich gradient,
 * geometry, and structured contrast that renders crisply under halftone dithering
 * and unveils vivid optical detail under pointer reveal / click bursts.
 */

import type { LearningDomainSpec } from "../data/homepageContent";

const encodeSvg = (svg: string): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;

const ARTWORKS: Record<LearningDomainSpec["id"], string> = {
  cs: encodeSvg(`
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
  <defs>
    <linearGradient id="bg-cs" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#06122e"/>
      <stop offset="52%" stop-color="#112858"/>
      <stop offset="100%" stop-color="#0c3a6e"/>
    </linearGradient>
    <radialGradient id="glow-cs" cx="55%" cy="45%" r="55%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.55"/>
      <stop offset="55%" stop-color="#2563eb" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#06122e" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="960" height="540" fill="url(#bg-cs)"/>
  <rect width="960" height="540" fill="url(#glow-cs)"/>
  <g stroke="#38bdf8" stroke-opacity="0.22" stroke-width="1.5">
    <path d="M0 90H960 M0 180H960 M0 270H960 M0 360H960 M0 450H960"/>
    <path d="M120 0V540 M240 0V540 M360 0V540 M480 0V540 M600 0V540 M720 0V540 M840 0V540"/>
  </g>
  <g fill="none" stroke="#60a5fa" stroke-width="5" stroke-linecap="round">
    <path d="M180 270 H370"/>
    <path d="M370 270 C420 140, 490 130, 560 175"/>
    <path d="M560 175 C630 220, 680 270, 790 270"/>
  </g>
  <rect x="92" y="218" width="136" height="104" rx="22" fill="#1e3a8a" stroke="#93c5fd" stroke-width="4"/>
  <rect x="330" y="218" width="136" height="104" rx="22" fill="#0e7490" stroke="#7dd3fc" stroke-width="4"/>
  <rect x="492" y="122" width="152" height="108" rx="24" fill="#312e81" stroke="#c4b5fd" stroke-width="4"/>
  <rect x="720" y="218" width="144" height="104" rx="22" fill="#1e3a8a" stroke="#60a5fa" stroke-width="4"/>
  <circle cx="160" cy="270" r="24" fill="#38bdf8"/>
  <circle cx="398" cy="270" r="26" fill="#f0f9ff"/>
  <circle cx="568" cy="176" r="28" fill="#a78bfa"/>
  <circle cx="792" cy="270" r="24" fill="#38bdf8"/>
</svg>`),

  algorithms: encodeSvg(`
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
  <defs>
    <linearGradient id="bg-alg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b102c"/>
      <stop offset="50%" stop-color="#281858"/>
      <stop offset="100%" stop-color="#0f2854"/>
    </linearGradient>
    <radialGradient id="glow-alg" cx="50%" cy="48%" r="55%">
      <stop offset="0%" stop-color="#a78bfa" stop-opacity="0.58"/>
      <stop offset="100%" stop-color="#0b102c" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="960" height="540" fill="url(#bg-alg)"/>
  <rect width="960" height="540" fill="url(#glow-alg)"/>
  <path d="M480 96 L280 230 L170 390 M280 230 L370 390 M480 96 L680 230 L580 390 M680 230 L790 390" stroke="#7c3aed" stroke-width="5" fill="none"/>
  <path d="M480 96 L680 230 L580 390" stroke="#38bdf8" stroke-width="6" fill="none"/>
  <circle cx="480" cy="96" r="46" fill="#4c1d95" stroke="#c4b5fd" stroke-width="5"/>
  <circle cx="280" cy="230" r="38" fill="#1e3a8a" stroke="#60a5fa" stroke-width="4"/>
  <circle cx="680" cy="230" r="42" fill="#0369a1" stroke="#7dd3fc" stroke-width="5"/>
  <circle cx="170" cy="390" r="32" fill="#1e293b" stroke="#64748b" stroke-width="4"/>
  <circle cx="370" cy="390" r="32" fill="#1e293b" stroke="#64748b" stroke-width="4"/>
  <circle cx="580" cy="390" r="38" fill="#6d28d9" stroke="#e9d5ff" stroke-width="5"/>
  <circle cx="790" cy="390" r="32" fill="#1e293b" stroke="#64748b" stroke-width="4"/>
</svg>`),

  math: encodeSvg(`
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
  <defs>
    <linearGradient id="bg-math" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#071330"/>
      <stop offset="60%" stop-color="#172c64"/>
      <stop offset="100%" stop-color="#1d4ed8"/>
    </linearGradient>
    <linearGradient id="curve-math" x1="0" y1="1" x2="1" y2="0">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="100%" stop-color="#f0f9ff"/>
    </linearGradient>
  </defs>
  <rect width="960" height="540" fill="url(#bg-math)"/>
  <circle cx="480" cy="270" r="190" fill="none" stroke="#60a5fa" stroke-opacity="0.35" stroke-width="3"/>
  <circle cx="480" cy="270" r="120" fill="none" stroke="#93c5fd" stroke-opacity="0.25" stroke-width="2" stroke-dasharray="10 8"/>
  <path d="M120 420 Q480 40 840 420 Z" fill="#38bdf8" fill-opacity="0.24"/>
  <path d="M120 420 Q480 40 840 420" fill="none" stroke="url(#curve-math)" stroke-width="7"/>
  <line x1="250" y1="330" x2="680" y2="120" stroke="#a78bfa" stroke-width="6"/>
  <circle cx="410" cy="252" r="22" fill="#f8fafc" stroke="#2563eb" stroke-width="6"/>
  <circle cx="620" cy="149" r="18" fill="#38bdf8"/>
</svg>`),

  physics: encodeSvg(`
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
  <defs>
    <linearGradient id="bg-phy" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#06142e"/>
      <stop offset="50%" stop-color="#093855"/>
      <stop offset="100%" stop-color="#0d4a6e"/>
    </linearGradient>
  </defs>
  <rect width="960" height="540" fill="url(#bg-phy)"/>
  <path d="M80 270 Q180 70 280 270 T480 270 T680 270 T880 270" fill="none" stroke="#38bdf8" stroke-width="8"/>
  <path d="M80 270 Q180 140 280 270 T480 270 T680 270 T880 270" fill="none" stroke="#a78bfa" stroke-width="5" stroke-opacity="0.8"/>
  <circle cx="280" cy="270" r="68" fill="#0ea5e9" fill-opacity="0.28" stroke="#7dd3fc" stroke-width="4"/>
  <circle cx="680" cy="270" r="68" fill="#38bdf8" fill-opacity="0.28" stroke="#bae6fd" stroke-width="4"/>
  <circle cx="480" cy="270" r="26" fill="#f0f9ff"/>
</svg>`),

  chemistry: encodeSvg(`
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
  <defs>
    <linearGradient id="bg-chem" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#062220"/>
      <stop offset="52%" stop-color="#064e3b"/>
      <stop offset="100%" stop-color="#0f3d56"/>
    </linearGradient>
  </defs>
  <rect width="960" height="540" fill="url(#bg-chem)"/>
  <polygon points="480,108 618,188 618,352 480,432 342,352 342,188" fill="#10b981" fill-opacity="0.22" stroke="#34d399" stroke-width="7"/>
  <polygon points="480,164 570,216 570,324 480,376 390,324 390,216" fill="none" stroke="#a7f3d0" stroke-width="4" stroke-dasharray="14 8"/>
  <line x1="618" y1="188" x2="770" y2="128" stroke="#38bdf8" stroke-width="6"/>
  <line x1="342" y1="352" x2="196" y2="418" stroke="#6ee7b7" stroke-width="6"/>
  <circle cx="480" cy="108" r="24" fill="#34d399"/>
  <circle cx="618" cy="188" r="24" fill="#38bdf8"/>
  <circle cx="770" cy="128" r="30" fill="#ecfdf5" stroke="#10b981" stroke-width="5"/>
  <circle cx="196" cy="418" r="30" fill="#d1fae5" stroke="#059669" stroke-width="5"/>
  <circle cx="342" cy="188" r="24" fill="#6ee7b7"/>
</svg>`),

  biology: encodeSvg(`
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
  <defs>
    <linearGradient id="bg-bio" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#071b24"/>
      <stop offset="50%" stop-color="#0f3e3b"/>
      <stop offset="100%" stop-color="#1e3a5f"/>
    </linearGradient>
    <radialGradient id="cell-bio" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#34d399" stop-opacity="0.65"/>
      <stop offset="70%" stop-color="#38bdf8" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#0f3e3b" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="960" height="540" fill="url(#bg-bio)"/>
  <circle cx="480" cy="270" r="210" fill="url(#cell-bio)" stroke="#6ee7b7" stroke-width="5"/>
  <circle cx="360" cy="240" r="78" fill="#10b981" fill-opacity="0.34" stroke="#a7f3d0" stroke-width="4"/>
  <circle cx="585" cy="296" r="92" fill="#2563eb" fill-opacity="0.35" stroke="#7dd3fc" stroke-width="4"/>
  <path d="M210 170 Q360 120 480 270 T760 220" fill="none" stroke="#f0fdf4" stroke-width="5" stroke-opacity="0.82"/>
</svg>`),
};

export function getDitherArtworkForDomain(
  domainId: LearningDomainSpec["id"],
): string {
  return ARTWORKS[domainId] ?? ARTWORKS.cs;
}
