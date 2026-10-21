import type { ExpoConfig } from "expo/config";
const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
const config: ExpoConfig = {
  name: "Peregrine",
  slug: "peregrine",
  version: "0.1.0",
  scheme: "peregrine",
  orientation: "default",
  userInterfaceStyle: "automatic",
  android: {
    package: "com.peregrine.mobile",
    ...(process.env.GOOGLE_SERVICES_JSON
      ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON }
      : {}),
  },
  ios: { bundleIdentifier: "com.peregrine.mobile", supportsTablet: true },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-notifications",
    "@react-native-community/datetimepicker",
  ],
  extra: { ...(projectId ? { eas: { projectId } } : {}) },
};
export default config;
