/// <reference types="node" />
import { readFileSync } from 'fs';
import { join } from 'path';
import { SUPPORT_EMAIL } from '../config';
import { PRIVACY_SECTIONS, PRIVACY_UPDATED } from '../content/legal';

/** The hosted policy (docs/privacy/index.html) must match the in-app policy. Regenerate with `npm run privacy-page`. */
describe('hosted privacy policy page', () => {
  const html = readFileSync(join(__dirname, '../../../docs/privacy/index.html'), 'utf8')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
  it('has the same date', () => expect(html).toContain(`Last updated ${PRIVACY_UPDATED}`));
  it('contains no unevaluated template code or placeholders', () => {
    expect(html).not.toMatch(/\$\{|`|SUPPORT_EMAIL|TODO/);
  });
  it('shows the support email', () => expect(html).toContain(SUPPORT_EMAIL));
  it.each(PRIVACY_SECTIONS.map((s) => [s.title, s] as const))('contains section "%s" verbatim', (_, s) => {
    expect(html).toContain(`<h2>${s.title}</h2>`);
    expect(html).toContain(s.body);
  });
});
