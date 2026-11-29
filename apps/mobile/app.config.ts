import type { ExpoConfig } from 'expo/config';

const mapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
const projectId = process.env.EAS_PROJECT_ID;
const googleServicesFile = process.env.ANDROID_GOOGLE_SERVICES_FILE;

export default {
  name: 'Byoo',
  slug: 'byoo',
  scheme: 'byoo',
  version: '1.0.0',
  platforms: ['android'],
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  android: {
    package: 'pk.byoo.mobile',
    versionCode: 1,
    ...(googleServicesFile ? { googleServicesFile } : {}),
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#5144E8' },
    permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION', 'POST_NOTIFICATIONS'],
    blockedPermissions: ['android.permission.RECORD_AUDIO', 'android.permission.READ_CONTACTS'],
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-font',
    'expo-notifications',
    ['expo-splash-screen', { image: './assets/adaptive-icon.png', imageWidth: 148, backgroundColor: '#5144E8' }],
    ['expo-location', { isAndroidBackgroundLocationEnabled: false }],
    ['expo-build-properties', { android: { minSdkVersion: 29, usesCleartextTraffic: process.env.EAS_BUILD_PROFILE !== 'production' } }],
    ...(mapsKey ? [['react-native-maps', { androidGoogleMapsApiKey: mapsKey }] as [string, { androidGoogleMapsApiKey: string }]] : []),
  ],
  extra: { ...(projectId ? { eas: { projectId } } : {}), mapsConfigured: Boolean(mapsKey) },
} satisfies ExpoConfig;
