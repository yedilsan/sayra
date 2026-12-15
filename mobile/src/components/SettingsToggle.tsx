import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radii } from '@/theme';

interface SettingsToggleProps {
  value: boolean;
  onChange: (value: boolean) => void;
  accessibilityLabel?: string;
}

export function SettingsToggle({ value, onChange, accessibilityLabel }: SettingsToggleProps) {
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value }}
      hitSlop={8}
      style={[styles.track, value && styles.trackOn]}
    >
      <View style={[styles.knob, value && styles.knobOn]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: 48,
    height: 28,
    borderRadius: radii.pill,
    backgroundColor: colors.line,
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  trackOn: {
    backgroundColor: colors.primary,
  },
  knob: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.white,
    alignSelf: 'flex-start',
    boxShadow: '0px 1px 3px rgba(23, 36, 59, 0.2)',
  },
  knobOn: {
    alignSelf: 'flex-end',
  },
});
