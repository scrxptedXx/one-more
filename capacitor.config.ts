import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.onemore.repcounter',
  appName: 'One More',
  webDir: 'dist',
  backgroundColor: '#050706',
  ios: {
    backgroundColor: '#050706',
    contentInset: 'never',
    allowsLinkPreview: false,
  },
};

export default config;
