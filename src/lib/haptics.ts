import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

export type ImpactLevel = 'light' | 'medium' | 'heavy';

const isNative = Capacitor.isNativePlatform();

const IMPACT_STYLE: Record<ImpactLevel, ImpactStyle> = {
  light: ImpactStyle.Light,
  medium: ImpactStyle.Medium,
  heavy: ImpactStyle.Heavy,
};

const WEB_IMPACT: Record<ImpactLevel, number> = { light: 8, medium: 14, heavy: 22 };
const WEB_SUCCESS = [12, 40, 24];

function webVibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Vibration is optional. Ignore devices that block it.
  }
}

/** Small tap feedback that uses the iPhone Taptic Engine inside the app. */
export function impact(level: ImpactLevel = 'light'): void {
  if (isNative) {
    void Haptics.impact({ style: IMPACT_STYLE[level] }).catch(() => {});
    return;
  }
  webVibrate(WEB_IMPACT[level]);
}

// iOS only ticks when a selection generator is started first. Start it on the
// first tick and keep it ready. Fast taps wait for the start to finish.
let selectionReady: Promise<void> | null = null;

/** Tick feedback for chips, presets and steppers. */
export function selection(): void {
  if (isNative) {
    const ready = selectionReady ?? Haptics.selectionStart();
    selectionReady = ready;
    void ready
      .then(() => Haptics.selectionChanged())
      .catch(() => {
        if (selectionReady === ready) selectionReady = null;
      });
    return;
  }
  webVibrate(5);
}

/** Pattern feedback when the set hits its goal. */
export function notifySuccess(): void {
  if (isNative) {
    void Haptics.notification({ type: NotificationType.Success }).catch(() => {});
    return;
  }
  webVibrate(WEB_SUCCESS);
}
