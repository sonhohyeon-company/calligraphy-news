// 개발용 가상 작품 이미지 (한지 + 먹 획 + 인장). 실제 작품이 아니다.

const strokes = (seed: number, w: number, h: number, n: number) => {
  let s = seed
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
  let out = ''
  for (let i = 0; i < n; i++) {
    const x = w * (0.15 + rnd() * 0.6)
    const y = h * (0.15 + rnd() * 0.65)
    const len = w * (0.15 + rnd() * 0.35)
    const thick = h * (0.02 + rnd() * 0.05)
    const vertical = rnd() > 0.55
    out += vertical
      ? `<path d="M${x} ${y} c ${thick} ${len * 0.3}, ${-thick * 0.6} ${len * 0.7}, ${thick * 0.4} ${len} c ${-thick * 1.2} ${-len * 0.2}, ${-thick * 1.6} ${-len * 0.7}, ${-thick * 0.8} ${-len} z" fill="#1d1f1c" opacity="${0.75 + rnd() * 0.25}" filter="url(#ink)"/>`
      : `<path d="M${x} ${y} c ${len * 0.3} ${-thick}, ${len * 0.7} ${thick * 0.5}, ${len} ${-thick * 0.3} c ${-len * 0.1} ${thick * 1.6}, ${-len * 0.7} ${thick * 1.4}, ${-len} ${thick * 0.9} z" fill="#1d1f1c" opacity="${0.75 + rnd() * 0.25}" filter="url(#ink)"/>`
  }
  return out
}

export function artworkSvg(w: number, h: number, seed: number, label: string, poster = false) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <filter id="paper"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" seed="${seed}"/><feColorMatrix values="0 0 0 0 0.93  0 0 0 0 0.90  0 0 0 0 0.83  0 0 0 0.35 0"/></filter>
    <filter id="ink"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="${seed}"/><feDisplacementMap in="SourceGraphic" scale="${w / 120}"/></filter>
  </defs>
  <rect width="100%" height="100%" fill="#f3eee2"/>
  <rect width="100%" height="100%" filter="url(#paper)"/>
  ${strokes(seed, w, h, poster ? 5 : 9)}
  <rect x="${w * 0.82}" y="${h * 0.8}" width="${w * 0.07}" height="${w * 0.07}" fill="#963e32" opacity="0.9"/>
  ${poster ? `<rect x="${w * 0.08}" y="${h * 0.06}" width="${w * 0.84}" height="${h * 0.16}" fill="#285348"/>
  <text x="50%" y="${h * 0.13}" font-family="Apple SD Gothic Neo, Malgun Gothic, sans-serif" font-size="${w * 0.055}" font-weight="700" fill="#fff" text-anchor="middle">샘플 공모전 포스터 (가상)</text>
  <text x="50%" y="${h * 0.18}" font-family="Apple SD Gothic Neo, Malgun Gothic, sans-serif" font-size="${w * 0.032}" fill="#fff" text-anchor="middle">개발용 이미지 · 실제 행사가 아닙니다</text>
  <text x="50%" y="${h * 0.93}" font-family="Apple SD Gothic Neo, Malgun Gothic, sans-serif" font-size="${w * 0.03}" fill="#20251f" text-anchor="middle">접수 기간과 대상은 기사 본문에 텍스트로 제공합니다</text>` : `<text x="${w * 0.05}" y="${h * 0.95}" font-family="Apple SD Gothic Neo, sans-serif" font-size="${w * 0.022}" fill="#505b55">${label}</text>`}
</svg>`
}

