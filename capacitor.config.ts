import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.lightdeco.app',
  appName: 'Light Deco',
  webDir: 'dist',
  ios: {
    contentInset: 'never',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 3000,
      launchAutoHide: false,
      backgroundColor: '#FDEEF6',
      iosSpinnerStyle: 'small',
      spinnerColor: '#FF3C6E',
    },
  },
};

export default config;
