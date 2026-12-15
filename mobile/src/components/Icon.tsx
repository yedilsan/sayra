import type { ColorValue } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/**
 * Line icons from the Say Ra design (24×24 grid, 2px round stroke).
 * Add new ones to `ICONS`; filled glyphs go to `FILLED_ICONS`.
 */
const ICONS = {
  grid: (
    <>
      <Rect x={3} y={3} width={7.5} height={7.5} rx={2} />
      <Rect x={13.5} y={3} width={7.5} height={7.5} rx={2} />
      <Rect x={3} y={13.5} width={7.5} height={7.5} rx={2} />
      <Rect x={13.5} y={13.5} width={7.5} height={7.5} rx={2} />
    </>
  ),
  star: <Path d="M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z" />,
  mic: (
    <>
      <Rect x={9} y={2.5} width={6} height={12} rx={3} />
      <Path d="M19 10.5v1a7 7 0 0 1-14 0v-1" />
      <Path d="M12 18.5v3" />
    </>
  ),
  stethoscope: (
    <>
      <Path d="M5 3v5a5 5 0 0 0 10 0V3" />
      <Path d="M10 13v2.5a5 5 0 0 0 10 0V14" />
      <Circle cx={20} cy={11.5} r={2.2} />
    </>
  ),
  user: (
    <>
      <Circle cx={12} cy={8} r={4} />
      <Path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  volume: (
    <>
      <Path d="M11 5 6.5 9H3.5v6h3l4.5 4z" />
      <Path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <Path d="M18.5 5.5a9 9 0 0 1 0 13" />
    </>
  ),
  'chevron-right': <Path d="m9 18 6-6-6-6" />,
  'chevron-down': <Path d="m6 9 6 6 6-6" />,
  'arrow-left': (
    <>
      <Path d="M19 12H5" />
      <Path d="m12 19-7-7 7-7" />
    </>
  ),
  check: <Path d="M20 6 9 17l-5-5" />,
  x: (
    <>
      <Path d="M18 6 6 18" />
      <Path d="m6 6 12 12" />
    </>
  ),
  search: (
    <>
      <Circle cx={11} cy={11} r={7} />
      <Path d="m20 20-3.5-3.5" />
    </>
  ),
  'shield-check': (
    <>
      <Path d="M12 21.5s7.5-3.8 7.5-9.5V5.2L12 2.5 4.5 5.2V12c0 5.7 7.5 9.5 7.5 9.5z" />
      <Path d="m9 12 2 2 4-4" />
    </>
  ),
  clock: (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 7v5l3 2" />
    </>
  ),
  wind: (
    <>
      <Path d="M3 8h11a3 3 0 1 0-3-3" />
      <Path d="M3 12h15a3 3 0 1 1-3 3" />
      <Path d="M3 16h7" />
    </>
  ),
  music: (
    <>
      <Path d="M9 18V5l11-2v13" />
      <Circle cx={6} cy={18} r={3} />
      <Circle cx={17} cy={16} r={3} />
    </>
  ),
  headphones: (
    <>
      <Path d="M3 15v-3a9 9 0 0 1 18 0v3" />
      <Rect x={2.5} y={14} width={5} height={7} rx={2} />
      <Rect x={16.5} y={14} width={5} height={7} rx={2} />
    </>
  ),
  smile: (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M8 14.5s1.5 2 4 2 4-2 4-2" />
      <Path d="M9 9.5h.01" />
      <Path d="M15 9.5h.01" />
    </>
  ),
  message: <Path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-5A8.5 8.5 0 1 1 21 11.5z" />,
  plus: (
    <>
      <Path d="M12 5v14" />
      <Path d="M5 12h14" />
    </>
  ),
  sparkle: (
    <>
      <Path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
      <Path d="M19 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" />
    </>
  ),
  bell: (
    <>
      <Path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" />
      <Path d="M10.3 20a2 2 0 0 0 3.4 0" />
    </>
  ),
  globe: (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M3 12h18" />
      <Path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18" />
    </>
  ),
  lock: (
    <>
      <Rect x={4} y={11} width={16} height={10} rx={2.5} />
      <Path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </>
  ),
  mail: (
    <>
      <Rect x={3} y={5} width={18} height={14} rx={2.5} />
      <Path d="m3.5 7 8.5 6 8.5-6" />
    </>
  ),
  phone: (
    <Path d="M21 16.5v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 1.1 3.7 2 2 0 0 1 3.1 1.5h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L7 9.4a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.8 2.2z" />
  ),
  logout: (
    <>
      <Path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <Path d="m16 17 5-5-5-5" />
      <Path d="M21 12H9" />
    </>
  ),
  pencil: <Path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z" />,
  trash: (
    <>
      <Path d="M3 6h18" />
      <Path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <Path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </>
  ),
  backspace: (
    <>
      <Path d="M21 5H9l-7 7 7 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z" />
      <Path d="m17 9-5 5" />
      <Path d="m12 9 5 5" />
    </>
  ),
  stop: <Rect x={6} y={6} width={12} height={12} rx={2} />,
  refresh: (
    <>
      <Path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" />
      <Path d="M21 3v5h-5" />
      <Path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" />
      <Path d="M3 21v-5h5" />
    </>
  ),
} as const;

const FILLED_ICONS = {
  play: <Path d="M7 4.5v15l12.5-7.5z" />,
  'star-fill': <Path d="M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z" />,
} as const;

export type IconName = keyof typeof ICONS | keyof typeof FILLED_ICONS;

interface IconProps {
  name: IconName;
  size?: number;
  color: ColorValue;
  strokeWidth?: number;
}

export function Icon({ name, size = 24, color, strokeWidth = 2 }: IconProps) {
  if (name in FILLED_ICONS) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
        {FILLED_ICONS[name as keyof typeof FILLED_ICONS]}
      </Svg>
    );
  }

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICONS[name as keyof typeof ICONS]}
    </Svg>
  );
}
