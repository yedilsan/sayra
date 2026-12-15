import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Icon } from '@/components/Icon';
import { colors, shadows } from '@/theme';

export type RecordPhase = 'idle' | 'recording' | 'analyzing' | 'result';

interface RecordButtonProps {
  phase: RecordPhase;
  onPress: () => void;
}

function PulsingDot({ delay }: { delay: number }) {
  const opacity = useSharedValue(0.25);

  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.25, { duration: delay }),
        withTiming(1, { duration: 400 }),
        withTiming(0.25, { duration: 400 }),
      ),
      -1,
      false,
    );
  }, [delay, opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return <Animated.View style={[styles.dot, style]} />;
}

export function RecordButton({ phase, onPress }: RecordButtonProps) {
  const { t } = useTranslation();
  const disabled = phase === 'analyzing' || phase === 'result';

  return (
    <View style={[styles.halo, phase === 'recording' && styles.haloRecording]}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={
          phase === 'recording' ? t('pronunciation.listening') : t('pronunciation.tapToRecord')
        }
        accessibilityState={{ disabled, busy: phase === 'analyzing' }}
        style={({ pressed }) => [
          styles.button,
          phase === 'recording' && styles.buttonRecording,
          phase === 'result' && styles.buttonDimmed,
          pressed && styles.buttonPressed,
        ]}
      >
        {phase === 'analyzing' ? (
          <View style={styles.dotsRow}>
            <PulsingDot delay={0} />
            <PulsingDot delay={150} />
            <PulsingDot delay={300} />
          </View>
        ) : phase === 'recording' ? (
          <Icon name="stop" size={32} color={colors.white} />
        ) : (
          <Icon name="mic" size={36} color={colors.white} />
        )}
      </Pressable>
    </View>
  );
}

const SIZE = 88;

const styles = StyleSheet.create({
  halo: {
    padding: 10,
    borderRadius: (SIZE + 20) / 2,
    backgroundColor: colors.primarySoft,
  },
  haloRecording: {
    backgroundColor: colors.kid.coral.soft,
  },
  button: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.primaryButton,
  },
  buttonRecording: {
    backgroundColor: colors.error,
  },
  buttonDimmed: {
    opacity: 0.35,
  },
  buttonPressed: {
    transform: [{ scale: 0.96 }],
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.white,
  },
});
