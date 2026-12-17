import { memo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';

/**
 * «Ра» — the Say Ra mascot, a smiling sun. It only appears on kid-facing screens
 * (praise, hints, empty states), never on parent screens.
 *
 * Everything about the character lives in this one file, so swapping it for another
 * mascot later means replacing this component and keeping the `mood` / `size` props.
 */
export type MascotMood = 'happy' | 'talking' | 'cheer';

interface MascotProps {
  mood?: MascotMood;
  size?: number;
}

const RAYS = Array.from({ length: 12 }, (_, i) => {
  const angle = (i * Math.PI) / 6;
  return { cx: 60 + 49 * Math.cos(angle), cy: 60 + 49 * Math.sin(angle) };
});

function Mouth({ mood }: { mood: MascotMood }) {
  switch (mood) {
    case 'talking':
      return (
        <>
          <Ellipse cx={60} cy={74} rx={8} ry={7} fill="#17233B" />
          <Ellipse cx={60} cy={77.5} rx={5} ry={3} fill="#FF7A6B" />
        </>
      );
    case 'cheer':
      return (
        <>
          <Path d="M48 68 Q60 84 72 68 Z" fill="#17233B" />
          <Ellipse cx={60} cy={75} rx={5} ry={2.5} fill="#FF7A6B" />
        </>
      );
    default:
      return (
        <Path
          d="M50 70 Q60 80 70 70"
          fill="none"
          stroke="#17233B"
          strokeWidth={4}
          strokeLinecap="round"
        />
      );
  }
}

export const Mascot = memo(function Mascot({ mood = 'happy', size = 96 }: MascotProps) {
  return (
    // Decorative, so hidden from screen readers. `aria-hidden` sits on a View because Svg
    // passes unknown props straight to the DOM on web, where `accessibilityElementsHidden`
    // made React log an error.
    <View aria-hidden style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 120 120">
        {RAYS.map((ray, index) => (
          <Circle key={index} cx={ray.cx} cy={ray.cy} r={9} fill="#FFC83D" />
        ))}
        <Circle cx={60} cy={60} r={42} fill="#FFC83D" />
        <Circle cx={60} cy={60} r={36} fill="#FFD666" />
        <Ellipse cx={38} cy={68} rx={7} ry={4.5} fill="#FF9E8F" />
        <Ellipse cx={82} cy={68} rx={7} ry={4.5} fill="#FF9E8F" />
        <Ellipse cx={47} cy={55} rx={5} ry={6.5} fill="#17233B" />
        <Ellipse cx={73} cy={55} rx={5} ry={6.5} fill="#17233B" />
        <Circle cx={48.8} cy={52.6} r={1.8} fill="#FFFFFF" />
        <Circle cx={74.8} cy={52.6} r={1.8} fill="#FFFFFF" />
        <Mouth mood={mood} />
      </Svg>
    </View>
  );
});
