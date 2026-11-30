// Brand rename, applied to the built output after the colour theme (scripts/build.mjs).
//
// A variant opts in with `brand: { name: 'Glocal AI' }`. The visible company name is replaced in
// page text, titles, meta, alt text, aria labels and inline data, everywhere it appears as a word.
// URLs, file names, e-mail addresses, social handles and domains are left alone, so every link
// and asset still resolves. The two logo images are redrawn as wordmarks at the same file paths
// and proportions, so the header and footer keep their size.
import fs from 'node:fs/promises';
import path from 'node:path';

// "HatchWorks AI", "HatchWorksAI", "HatchworksAI", "HatchWorks", "HATCHWORKS" as words:
// not preceded by a URL / handle / file-name character, not followed by a path, extension or domain
const NAME = /(?<![\w@/.\-#=%])(?:Hatch[Ww]orks(?:(?:\s|&nbsp;|\u00a0)?A[Ii](?![a-z]))?|HATCHWORKS(?:(?:\s|&nbsp;)?AI)?)(?![\w\-]*\.(?:svg|png|jpe?g|webp|gif|avif|mp4|pdf|com|io|net|co)\b)(?![\w/])/g;

const LOGOS = {
  // header / footer logo on dark surfaces (white artwork, displayed 182 x 21)
  'assets/wp-content/uploads/2021/04/HatchWorks-AIor.svg': { w: 476.806, h: 55.314, fill: '#fff', accent: '#dec4a5' },
  // inline logo on light surfaces (grey artwork)
  'assets/wp-content/uploads/2024/06/HatchworksAI.svg': { w: 397.96, h: 50.82, fill: '#373a44', accent: '#8e6954' },
};

// a globe mark (global + local) followed by the name: first word bold, the rest light
const wordmark = (name, { w, h, fill, accent }) => {
  const [first, ...rest] = name.split(' ');
  const r = h * 0.44, cx = r + 2, cy = h / 2, sw = (h * 0.075).toFixed(2);
  const globe =
    `<g fill="none" stroke="${accent}" stroke-width="${sw}">` +
    `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${r.toFixed(2)}"/>` +
    `<ellipse cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" rx="${(r * 0.45).toFixed(2)}" ry="${r.toFixed(2)}"/>` +
    `<path d="M${(cx - r).toFixed(2)} ${cy.toFixed(2)}H${(cx + r).toFixed(2)}"/></g>` +
    `<circle cx="${(cx + r * 0.62).toFixed(2)}" cy="${(cy - r * 0.62).toFixed(2)}" r="${(h * 0.11).toFixed(2)}" fill="${accent}"/>`;
  const x = (cx + r + h * 0.32).toFixed(2);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${name}">` + globe +
    `<text x="${x}" y="${(h * 0.84).toFixed(2)}" font-family="Poppins, 'Segoe UI', Arial, Helvetica, sans-serif" font-size="${(h * 1.02).toFixed(2)}" fill="${fill}" letter-spacing="0.5">` +
    `<tspan font-weight="700">${first}</tspan>${rest.length ? `<tspan font-weight="300" fill="${accent}"> ${rest.join(' ')}</tspan>` : ''}</text></svg>
`;
};

async function* walk(dir) {
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (p.includes(`${path.sep}wp-content${path.sep}`) || e.name === 'wp-content') continue;   // vendor assets
      yield* walk(p);
    } else if (/\.(html|json|js)$/.test(e.name)) yield p;
  }
}

export async function brandDist(dist, brand) {
  const name = brand.name;
  const upper = name.toUpperCase();
  let files = 0, hits = 0;
  for await (const file of walk(dist)) {
    const src = await fs.readFile(file, 'utf8');
    let n = 0;
    const out = src.replace(NAME, m => { n++; return m === m.toUpperCase() ? upper : name; });
    if (n) { await fs.writeFile(file, out); files++; hits += n; }
  }
  let logos = 0;
  for (const [rel, spec] of Object.entries(LOGOS)) {
    const p = path.join(dist, rel);
    try { await fs.access(p); } catch { continue; }
    await fs.writeFile(p, wordmark(name, spec));
    logos++;
  }
  return { files, hits, logos };
}
