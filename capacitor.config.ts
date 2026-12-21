import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.onemore.repcounter',
  appName: 'One More',
  webDir: 'dist',
  backgroundColor: '#060807',
  ios: {
    backgroundColor: '#060807',
    contentInset: 'never',
    allowsLinkPreview: false,
  },
};

export default config;
