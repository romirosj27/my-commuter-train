// Draws the app icon, splash and favicon. Run from the project folder: node scripts/make-icons.cjs
const { chromium } = require('playwright');
const arch = (c1, c2) => `<g fill="none"><path d="M44,104 Q160,-80 276,104" stroke="${c2}" stroke-width="15"/>
${Array.from({ length: 8 }, (_, i) => 80 + i * 22.8).map((x) => `<path d="M${x},${12 + 92 * ((x - 160) / 116) ** 2} V78" stroke="${c1}" stroke-width="5"/>`).join('')}
<path d="M6,82 H314" stroke="${c1}" stroke-width="12"/></g><g fill="${c1}"><rect x="18" y="46" width="26" height="70"/><rect x="276" y="46" width="26" height="70"/></g>`;
const svg = (size, w, bg) => `<body style="margin:0"><svg width="${size}" height="${size}" viewBox="0 0 100 100" style="background:${bg};display:block"><svg x="${(100 - w) / 2}" y="${50 - (w * 116) / 640}" width="${w}" height="${(w * 116) / 320}" viewBox="0 0 320 116">${arch('#fff', '#FFCB1F')}</svg></svg>`;
(async () => {
  const b = await chromium.launch();
  for (const [name, size, w, bg] of [['icon', 1024, 80, '#0F5A47'], ['adaptive-icon', 1024, 54, 'transparent'], ['splash', 600, 96, 'transparent'], ['favicon', 64, 90, '#0F5A47']]) {
    const p = await b.newPage({ viewport: { width: size, height: size } });
    await p.setContent(svg(size, w, bg));
    await p.screenshot({ path: `assets/${name}.png`, omitBackground: bg === 'transparent' });
  }
  await b.close();
})();
