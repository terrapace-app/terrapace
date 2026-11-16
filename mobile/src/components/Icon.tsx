import Svg, { Circle, Path, Rect } from 'react-native-svg';

const ICONS = {
  plus: <Path d="M12 5v14M5 12h14" />,
  settings: (
    <>
      <Path d="M10.3 3h3.4l.5 2.4 1.7.9 2.3-.9 1.7 2.9-1.8 1.6v2l1.8 1.6-1.7 2.9-2.3-.9-1.7.9-.5 2.4h-3.4l-.5-2.4-1.7-.9-2.3.9-1.7-2.9L6 13v-2L4.2 9.4l1.7-2.9 2.3.9 1.7-.9z" />
      <Circle cx="12" cy="12" r="2.8" />
    </>
  ),
  more: (
    <>
      <Circle cx="5" cy="12" r="1.4" fill="currentColor" />
      <Circle cx="12" cy="12" r="1.4" fill="currentColor" />
      <Circle cx="19" cy="12" r="1.4" fill="currentColor" />
    </>
  ),
  chevron: <Path d="m9 5 7 7-7 7" />,
  play: <Path d="M7 4.5v15l12-7.5z" fill="currentColor" />,
  pause: (
    <>
      <Rect x="6" y="4.5" width="4" height="15" rx="1" fill="currentColor" />
      <Rect x="14" y="4.5" width="4" height="15" rx="1" fill="currentColor" />
    </>
  ),
  flag: <Path d="M5 21V4M5 4h11l-2 4 2 4H5" />,
  upload: <Path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4" />,
  trash: <Path d="M5 7h14M9.5 7V4.5h5V7M7 7l1 13h8l1-13" />,
  copy: (
    <>
      <Rect x="8" y="8" width="12" height="12" rx="2" />
      <Path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" />
    </>
  ),
  edit: <Path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />,
  mountain: <Path d="m2.5 19.5 6.5-11.5 3.5 6 2.5-3.5 6.5 9z" />,
  info: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M12 11v6M12 7.5v.5" />
    </>
  ),
  warning: <Path d="M12 3 2 20h20zM12 10v4.5M12 17.5v.5" />,
  gps: (
    <>
      <Circle cx="12" cy="12" r="3.5" />
      <Circle cx="12" cy="12" r="7.5" />
      <Path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2" />
    </>
  ),
  close: <Path d="M6 6l12 12M18 6 6 18" />,
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color: string }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      color={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICONS[name]}
    </Svg>
  );
}
