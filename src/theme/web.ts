import { Platform, type TextStyle } from 'react-native';

/**
 * Inputs draw their own focus border (primary colour), so the browser's focus ring — which
 * ignores `outlineWidth: 0` — is turned off. Web only (native has no focus ring). Not for
 * buttons: they keep the default ring for keyboard users.
 */
export const noOutline = (Platform.OS === 'web' ? { outlineWidth: 0, outlineStyle: 'none' } : {}) as unknown as TextStyle;
