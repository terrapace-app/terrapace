// Generates docs/privacy/index.html from the app's own policy text (single source of truth).
const fs = require('fs');
const src = fs.readFileSync('src/content/legal.ts', 'utf8');
const cfg = fs.readFileSync('src/config.ts', 'utf8');
const APP_NAME = /APP_NAME = '([^']+)'/.exec(cfg)[1];
const SUPPORT_EMAIL = /SUPPORT_EMAIL = '([^']*)'/.exec(cfg)[1];
const updated = /PRIVACY_UPDATED = '([^']+)'/.exec(src)[1];
const block = src.slice(src.indexOf('PRIVACY_SECTIONS'));
const sections = [...block.matchAll(/title: '([^']+)',\s*body:\s*(`[^`]*`|'(?:[^'\\]|\\.)*')/g)].map((m) => {
  let body = m[2].slice(1, -1).replace(/\\'/g, "'");
  body = body.replace(/\$\{APP_NAME\}/g, APP_NAME).replace(/\$\{SUPPORT_EMAIL \? ` Questions: \$\{SUPPORT_EMAIL\}\.` : ''\}/g, SUPPORT_EMAIL ? ` Questions: ${SUPPORT_EMAIL}.` : '');
  return { title: m[1], body };
});
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${APP_NAME} — Privacy policy</title>
<style>
  :root { color-scheme: light dark; --bg:#F4F5F8; --card:#fff; --text:#0D0F16; --muted:#5A6274; --accent:#B33C00; }
  @media (prefers-color-scheme: dark) { :root { --bg:#090A0F; --card:#12151F; --text:#F2F3F7; --muted:#959CB0; --accent:#FF7433; } }
  body { margin:0; background:var(--bg); color:var(--text); font:16px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  main { max-width:720px; margin:0 auto; padding:32px 16px 64px; }
  h1 { font-size:28px; margin:0 0 4px; } h1 span { color:var(--accent); }
  .updated { color:var(--muted); margin:0 0 24px; }
  section { background:var(--card); border-radius:16px; padding:16px 20px; margin-bottom:12px; }
  h2 { font-size:17px; margin:0 0 6px; } p { margin:0; }
</style>
</head>
<body>
<main>
<h1>${esc(APP_NAME)} <span>Privacy policy</span></h1>
<p class="updated">Last updated ${esc(updated)}</p>
${sections.map((s) => `<section><h2>${esc(s.title)}</h2><p>${esc(s.body)}</p></section>`).join('\n')}
${SUPPORT_EMAIL ? '' : '<!-- TODO: set SUPPORT_EMAIL in mobile/src/config.ts and regenerate this page -->'}
</main>
</body>
</html>
`;
fs.writeFileSync('../docs/privacy/index.html', html);
console.log('sections:', sections.map((s) => s.title).join(', '));
