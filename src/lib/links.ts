import { Platform } from 'react-native';

/**
 * Public privacy policy: public/privacy.html. Google's OAuth consent screen (Branding) links to
 * the same page, so keep it true whenever what Nhịp stores or sends changes.
 */
export const PRIVACY_URL = Platform.OS === 'web' ? '/privacy.html' : 'https://nhip-notion.netlify.app/privacy.html';
