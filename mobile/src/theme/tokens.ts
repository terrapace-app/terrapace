export interface Palette {
  bg: string;
  card: string;
  cardAlt: string;
  border: string;
  text: string;
  textSecondary: string;
  muted: string;
  /** Brand fill (buttons, selected chips). Text on it uses `onAccent`. */
  accent: string;
  onAccent: string;
  /** Brand colour safe for text on `bg`/`card`. */
  accentText: string;
  trailText: string;
  ahead: string;
  behind: string;
  warnText: string;
  warnBg: string;
  danger: string;
  chart: string;
  chartFill: string;
  statusBar: 'light' | 'dark';
}

export const dark: Palette = {
  bg: '#090A0F',
  card: '#12151F',
  cardAlt: '#181C29',
  border: '#2A3145',
  text: '#F2F3F7',
  textSecondary: '#C3C8D6',
  muted: '#959CB0',
  accent: '#FF5500',
  onAccent: '#090A0F',
  accentText: '#FF7433',
  trailText: '#00E676',
  ahead: '#00E676',
  behind: '#FF6B6B',
  warnText: '#F2C14E',
  warnBg: '#2A2210',
  danger: '#FF6B6B',
  chart: '#FF5500',
  chartFill: 'rgba(255,85,0,0.18)',
  statusBar: 'light',
};

export const light: Palette = {
  bg: '#F4F5F8',
  card: '#FFFFFF',
  cardAlt: '#ECEEF3',
  border: '#D3D7E0',
  text: '#0D0F16',
  textSecondary: '#363D4D',
  muted: '#5A6274',
  accent: '#FF5500',
  onAccent: '#090A0F',
  accentText: '#B33C00',
  trailText: '#05753F',
  ahead: '#05753F',
  behind: '#C0262D',
  warnText: '#7A5200',
  warnBg: '#FFF4D6',
  danger: '#C0262D',
  chart: '#D94800',
  chartFill: 'rgba(217,72,0,0.14)',
  statusBar: 'dark',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 10, md: 14, lg: 20, pill: 999 };
/** Minimum touch target (Apple HIG 44 pt; Android 48 dp). */
export const MIN_TOUCH = 48;
