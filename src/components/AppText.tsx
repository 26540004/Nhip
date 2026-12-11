import { Text, type TextProps } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { HEADING_VARIANTS, tabular, textStyle, type TextVariant } from '../theme/typography';

export type { TextVariant };
export type TextTone = 'heading' | 'body' | 'muted' | 'primary' | 'danger' | 'warning' | 'success' | 'study' | 'work';

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  tone?: TextTone;
  /** Tabular digits for times, durations, counters. */
  numeric?: boolean;
  /** Use a heavier weight of the body face (labels on buttons, small headings). */
  weight?: 'medium' | 'semibold' | 'bold';
}

export function AppText({ variant = 'body', tone, numeric, weight, style, ...rest }: AppTextProps) {
  const { colors, fonts } = useTheme();
  const defaultTone: TextTone = HEADING_VARIANTS.includes(variant) ? 'heading' : 'body';
  const toneColor: Record<TextTone, string> = {
    heading: colors.textHeading,
    body: colors.textBody,
    muted: colors.textMuted,
    primary: colors.primaryText,
    danger: colors.danger,
    warning: colors.warning,
    success: colors.success,
    study: colors.studyText,
    work: colors.workText,
  };
  return (
    <Text
      maxFontSizeMultiplier={1.6}
      style={[
        textStyle(variant, fonts),
        { color: toneColor[tone ?? defaultTone] },
        weight && { fontFamily: fonts[weight] },
        numeric && tabular,
        style,
      ]}
      {...rest}
    />
  );
}
