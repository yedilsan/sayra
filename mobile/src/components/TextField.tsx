import { useState } from 'react';
import { StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { colors, fontFamily, radii, type } from '@/theme';

interface TextFieldProps extends TextInputProps {
  /** Small caption above the box. */
  label?: string;
  /** Leading line icon inside the box. */
  icon?: IconName;
  /** Inline validation message shown under the field; also puts it in the error state. */
  error?: string | null;
}

export function TextField({ label, icon, error, style, onFocus, onBlur, ...props }: TextFieldProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.wrapper}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.box, focused && styles.focused, !!error && styles.errorBorder]}>
        {icon ? <Icon name={icon} size={20} color={colors.inkFaint} /> : null}
        <TextInput
          placeholderTextColor={colors.inkFaint}
          accessibilityLabel={label}
          accessibilityHint={error ?? undefined}
          style={[styles.input, style]}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          {...props}
        />
      </View>
      {error ? (
        <Text style={styles.errorText} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 6,
  },
  label: {
    ...type.caption,
    color: colors.inkMuted,
  },
  box: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
  },
  focused: {
    borderColor: colors.primary,
  },
  errorBorder: {
    borderColor: colors.error,
  },
  input: {
    flex: 1,
    minHeight: 48,
    fontFamily: fontFamily.semiBold,
    fontSize: 16,
    color: colors.ink,
    paddingVertical: 12,
  },
  errorText: {
    ...type.caption,
    color: colors.error,
    marginLeft: 4,
  },
});
