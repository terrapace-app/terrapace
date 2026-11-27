// Reads the in-app privacy policy (src/content/legal.ts) and app config (src/config.ts) and returns
// the evaluated text, so the hosted pages always match the app exactly. Shared by the docs page
// generator and the website build.
const fs = require('fs');
const path = require('path');

function readPrivacy(mobileDir = path.join(__dirname, '..')) {
  const legal = fs.readFileSync(path.join(mobileDir, 'src/content/legal.ts'), 'utf8');
  const cfg = fs.readFileSync(path.join(mobileDir, 'src/config.ts'), 'utf8');
  const str = (name) => {
    const m = new RegExp(`export const ${name} = '([^']*)'`).exec(cfg);
    if (!m) throw new Error(`config.ts: ${name} not found`);
    return m[1];
  };
  const APP_NAME = str('APP_NAME');
  const SUPPORT_EMAIL = str('SUPPORT_EMAIL');
  const updated = /PRIVACY_UPDATED = '([^']+)'/.exec(legal)[1];
  // Evaluate the PRIVACY_SECTIONS array literal (plain objects + template strings) with the config values.
  const start = legal.indexOf('= [', legal.indexOf('export const PRIVACY_SECTIONS'));
  const end = legal.indexOf('\n];', start);
  if (start < 0 || end < 0) throw new Error('legal.ts: PRIVACY_SECTIONS not found');
  const literal = legal.slice(start + 2, end + 2);
  const sections = new Function('APP_NAME', 'SUPPORT_EMAIL', `return ${literal};`)(APP_NAME, SUPPORT_EMAIL);
  for (const s of sections) if (/\$\{|`/.test(s.body)) throw new Error(`Unevaluated template in "${s.title}"`);
  return { APP_NAME, SUPPORT_EMAIL, updated, sections };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

module.exports = { readPrivacy, esc };
