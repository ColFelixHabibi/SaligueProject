import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.indeciana.saligue',
  appName: 'Saligue',
  // Static export from `npm run build:app`.
  webDir: 'out',
  backgroundColor: '#ffffff',
  plugins: {
    // Native Google sign-in (Android's account picker inside the app). Only Google is bundled: no Facebook, Apple or
    // Twitter code ships in Saligue.
    SocialLogin: {
      providers: { google: true, facebook: false, apple: false, twitter: false },
      logLevel: 1,
    },
  },
};

export default config;
