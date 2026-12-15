import type { TextStyle } from 'react-native';

export const fontFamily = {
  regular: 'Nunito_400Regular',
  semiBold: 'Nunito_600SemiBold',
  bold: 'Nunito_700Bold',
  extraBold: 'Nunito_800ExtraBold',
  black: 'Nunito_900Black',
} as const;

export type FontWeightToken = keyof typeof fontFamily;

export function textStyle(weight: FontWeightToken, size: number, extra?: TextStyle): TextStyle {
  return {
    fontFamily: fontFamily[weight],
    fontSize: size,
    ...extra,
  };
}

/** Text styles from the Figma file (family Nunito). Spread into a StyleSheet entry. */
export const type = {
  display: textStyle('extraBold', 34, { lineHeight: 40 }),
  h1: textStyle('extraBold', 26, { lineHeight: 32 }),
  h2: textStyle('bold', 20, { lineHeight: 26 }),
  h3: textStyle('bold', 17, { lineHeight: 22 }),
  body: textStyle('regular', 16, { lineHeight: 22 }),
  bodyStrong: textStyle('semiBold', 16, { lineHeight: 22 }),
  caption: textStyle('semiBold', 13, { lineHeight: 18 }),
  kidLabel: textStyle('extraBold', 18, { lineHeight: 22 }),
  button: textStyle('bold', 17, { lineHeight: 22 }),
  tabLabel: textStyle('semiBold', 11, { lineHeight: 14 }),
} satisfies Record<string, TextStyle>;
