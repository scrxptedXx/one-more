import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

export type ImpactLevel = 'light' | 'medium' | 'heavy';
export type NoticeKind = 'success' | 'warning' | 'error';

const isNative = Capacitor.isNativePlatform();

const IMPACT_STYLE: Record<ImpactLevel, ImpactStyle> = {
  light: ImpactStyle.Light,
  medium: ImpactStyle.Medium,
  heavy: ImpactStyle.Heavy,
};

const NOTICE_TYPE: Record<NoticeKind, NotificationType> = {
  success: NotificationType.Success,
  warning: NotificationType.Warning,
  error: NotificationType.Error,
};

const WEB_IMPACT: Record<ImpactLevel, number> = { light: 8, medium: 14, heavy: 22 };

const WEB_NOTICE: Record<NoticeKind, number | number[]> = {
  success: [12, 40, 24],
  warning: [16, 50, 16],
  error: [24, 60, 24],
};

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

/** Tick feedback for chips, presets and steppers. */
export function selection(): void {
  if (isNative) {
    void Haptics.selectionChanged().catch(() => {});
    return;
  }
  webVibrate(5);
}

/** Pattern feedback for success, warning and error moments. */
export function notify(kind: NoticeKind = 'success'): void {
  if (isNative) {
    void Haptics.notification({ type: NOTICE_TYPE[kind] }).catch(() => {});
    return;
  }
  webVibrate(WEB_NOTICE[kind]);
}
