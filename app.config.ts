import type { ExpoConfig } from 'expo/config';
import { type ConfigPlugin, withEntitlementsPlist } from 'expo/config-plugins';

const IS_DEV = process.env.APP_VARIANT === 'development';
const IS_PREVIEW = process.env.APP_VARIANT === 'preview';

const bundleIdentifier = IS_DEV ? 'app.nhip.planner.dev' : IS_PREVIEW ? 'app.nhip.planner.preview' : 'app.nhip.planner';

/**
 * Free, self-signed build (Xcode + a free Apple ID, no Apple Developer Program):
 * NHIP_FREE_SIGNING=1 removes Apple Push (not allowed for a free Personal Team) and makes the
 * app schedule its morning brief / evening review / deadline reminders locally instead.
 * NHIP_BUNDLE_ID lets you pick a bundle id no one else has registered (required by Apple).
 */
const FREE_SIGNING = process.env.NHIP_FREE_SIGNING === '1';

/** Free build: strip capabilities a free Personal Team can't sign, whichever plugin added them. */
const withoutPaidCapabilities: ConfigPlugin = (c) =>
  withEntitlementsPlist(c, (m) => {
    delete m.modResults['aps-environment'];
    delete m.modResults['com.apple.developer.applesignin'];
    return m;
  });

const name = IS_DEV ? 'Nhịp (Dev)' : IS_PREVIEW ? 'Nhịp (Preview)' : 'Nhịp';

const config: ExpoConfig = {
  name,
  slug: 'nhip',
  scheme: 'nhip',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'dark',
  backgroundColor: '#0A0C1D',
  ios: {
    bundleIdentifier: FREE_SIGNING && process.env.NHIP_BUNDLE_ID ? process.env.NHIP_BUNDLE_ID : bundleIdentifier,
    supportsTablet: false,
    // Sign in with Apple is a paid-team capability: off in the free build (use Google).
    usesAppleSignIn: !FREE_SIGNING,
    infoPlist: {
      // Background audio so lecture recording continues with the screen locked.
      UIBackgroundModes: FREE_SIGNING ? ['audio'] : ['audio', 'remote-notification'],
      NSMicrophoneUsageDescription: 'Nhịp cần micro để ghi âm bài giảng và nhập việc bằng giọng nói.',
      NSCameraUsageDescription: 'Nhịp cần camera để chụp ảnh bảng, slide và tài liệu vào ghi chú.',
      NSPhotoLibraryUsageDescription: 'Nhịp cần truy cập thư viện ảnh để đính kèm ảnh vào ghi chú và việc.',
      // iOS has no Info.plist string for notifications; the Vietnamese explanation is shown
      // in-app (onboarding step 5) right before requesting permission.
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  web: {
    bundler: 'metro',
    output: 'single',
    favicon: './assets/favicon.png',
  },
  plugins: [
    // The browser demo is hosted under an arbitrary path: ship one bundle (no lazy route chunks).
    ['expo-router', process.env.EXPO_PUBLIC_DEMO === '1' ? { asyncRoutes: { web: false } } : {}],
    'expo-font',
    [
      'expo-splash-screen',
      {
        backgroundColor: '#0A0C1D',
        image: './assets/splash-icon.png',
        imageWidth: 160,
      },
    ],
    'expo-secure-store',
    'expo-web-browser',
    ...(FREE_SIGNING ? [] : ['expo-apple-authentication' as const]),
    [
      'expo-audio',
      {
        microphonePermission: 'Nhịp cần micro để ghi âm bài giảng và nhập việc bằng giọng nói.',
        enableBackgroundRecording: true,
      },
    ],
    [
      'expo-notifications',
      {
        color: '#8B7CFF',
        // No APNs entitlement in the free build (a free Apple ID can't sign it).
        enableRemoteNotifications: !FREE_SIGNING,
      },
    ],
    [
      'expo-image-picker',
      {
        photosPermission: 'Nhịp cần truy cập thư viện ảnh để đính kèm ảnh vào ghi chú và việc.',
        cameraPermission: 'Nhịp cần camera để chụp ảnh bảng, slide và tài liệu vào ghi chú.',
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
    supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    localOnlyReminders: FREE_SIGNING,
    freeSigning: FREE_SIGNING,
    // Free build: when it was built, so the app can remind you to re-install before day 7.
    builtAt: FREE_SIGNING ? Date.now() : null,
    eas: {
      projectId: process.env.EAS_PROJECT_ID,
    },
  },
};

export default FREE_SIGNING ? withoutPaidCapabilities(config) : config;
