// Generates docs/privacy/index.html from the app's own policy text (single source of truth).
const fs = require('fs');
const path = require('path');
const { readPrivacy, esc } = require('./privacy-sections.cjs');

const { APP_NAME, SUPPORT_EMAIL, updated, sections } = readPrivacy();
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
</main>
</body>
</html>
`;
fs.writeFileSync(path.join(__dirname, '../../docs/privacy/index.html'), html);
console.log('sections:', sections.map((s) => s.title).join(', '));
