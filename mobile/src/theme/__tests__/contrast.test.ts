import { contrastRatio } from '../contrast';
import { type Palette, dark, light } from '../tokens';

const TEXT_ON_SURFACES: (keyof Palette)[] = ['text', 'textSecondary', 'muted', 'accentText', 'trailText', 'ahead', 'behind', 'danger'];

describe.each([
  ['dark', dark],
  ['light', light],
])('%s palette meets WCAG AA (4.5:1) for text', (_, p) => {
  it.each(TEXT_ON_SURFACES)('%s on bg, card and cardAlt', (key) => {
    for (const surface of [p.bg, p.card, p.cardAlt]) {
      expect(contrastRatio(p[key] as string, surface)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('text on the accent fill', () => expect(contrastRatio(p.onAccent, p.accent)).toBeGreaterThanOrEqual(4.5));
  it('warning text on the warning background', () => expect(contrastRatio(p.warnText, p.warnBg)).toBeGreaterThanOrEqual(4.5));
});

it('computes known ratios', () => {
  expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
  expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 6);
});
