import type { ExpoConfig } from 'expo/config';
const { resolveApiBase } = require('./src/lib/endpoint.ts') as typeof import('./src/lib/endpoint');

const mapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
const projectId = process.env.EAS_PROJECT_ID;
const googleServicesFile = process.env.ANDROID_GOOGLE_SERVICES_FILE;
const hostedBuild = Boolean(process.env.EAS_BUILD_PROFILE) || process.env.BYOO_REQUIRE_HOSTED_API === '1';
if (hostedBuild && !resolveApiBase(process.env.EXPO_PUBLIC_API_URL, false)) {
  throw new Error('Set EXPO_PUBLIC_API_URL to the deployed HTTPS Byoo API before building Android.');
}

export default {
  name: 'Byoo',
  slug: 'byoo',
  scheme: 'byoo',
  version: '1.7.0',
  platforms: ['android'],
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  android: {
    package: 'pk.byoo.mobile',
    versionCode: 11,
    ...(googleServicesFile ? { googleServicesFile } : {}),
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#13513c' },
    permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION', 'POST_NOTIFICATIONS'],
    blockedPermissions: ['android.permission.RECORD_AUDIO', 'android.permission.READ_CONTACTS'],
  },
  plugins: [
    './with-payment-sheet.cjs',
    'expo-router',
    'expo-secure-store',
    'expo-font',
    'expo-notifications',
    ['expo-splash-screen', { image: './assets/adaptive-icon.png', imageWidth: 148, backgroundColor: '#13513c' }],
    ['expo-location', { isAndroidBackgroundLocationEnabled: false }],
    ['expo-build-properties', { android: { minSdkVersion: 29, usesCleartextTraffic: !hostedBuild } }],
    ...(mapsKey ? [['react-native-maps', { androidGoogleMapsApiKey: mapsKey }] as [string, { androidGoogleMapsApiKey: string }]] : []),
  ],
  extra: { ...(projectId ? { eas: { projectId } } : {}), mapsConfigured: Boolean(mapsKey) },
} satisfies ExpoConfig;
