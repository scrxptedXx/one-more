import { Capacitor, registerPlugin } from '@capacitor/core';
import type { HapticLevel, Settings } from './session';

type SoundKind = 'rep' | 'complete' | 'preview';

interface NativeFeedbackPlugin {
  impact(options: { intensity: number; sharpness: number }): Promise<void>;
  tick(options: { intensity: number; sharpness: number }): Promise<void>;
  snap(options: { intensity: number; sharpness: number }): Promise<void>;
  completion(): Promise<void>;
  playSound(options: { kind: SoundKind; resume?: boolean }): Promise<void>;
  setKeepAwake(options: { enabled: boolean }): Promise<void>;
  getStatus(): Promise<{ haptics: 'core' | 'basic'; sound: boolean; keepAwake: boolean }>;
}

export type HapticSupport = 'core' | 'basic' | 'none';
export type AudioSupport = 'native' | 'web' | 'none';
export type WakeSupport = 'native' | 'web' | 'none';

export interface Capabilities {
  haptics: HapticSupport;
  sound: AudioSupport;
  keepAwake: WakeSupport;
  routeGuard: boolean;
}

const NativeFeedback = registerPlugin<NativeFeedbackPlugin>('NativeFeedback');

type ActiveHaptic = Exclude<HapticLevel, 'off'>;

interface HapticParams {
  intensity: number;
  sharpness: number;
}

const REP_PRESETS: Record<ActiveHaptic, HapticParams> = {
  soft: { intensity: 0.6, sharpness: 0.62 },
  medium: { intensity: 0.82, sharpness: 0.76 },
  strong: { intensity: 1, sharpness: 0.88 },
};

const TICK_PRESETS: Record<ActiveHaptic, HapticParams> = {
  soft: { intensity: 0.36, sharpness: 0.88 },
  medium: { intensity: 0.52, sharpness: 0.92 },
  strong: { intensity: 0.68, sharpness: 0.96 },
};

const SNAP_PRESETS: Record<ActiveHaptic, HapticParams> = {
  soft: { intensity: 0.62, sharpness: 0.62 },
  medium: { intensity: 0.8, sharpness: 0.66 },
  strong: { intensity: 0.96, sharpness: 0.7 },
};

const WEB_REP: Record<ActiveHaptic, number> = { soft: 12, medium: 16, strong: 22 };
const WEB_TICK: Record<ActiveHaptic, number> = { soft: 4, medium: 5, strong: 7 };
const WEB_SNAP: Record<ActiveHaptic, number> = { soft: 10, medium: 14, strong: 18 };
const WEB_LEVEL_SCALE: Record<ActiveHaptic, number> = { soft: 0.6, medium: 0.8, strong: 1 };

export type ActionWeight = 'light' | 'medium' | 'strong';

function hasNativePlugin(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('NativeFeedback');
}

function webVibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Vibration is optional. Ignore devices that block it.
  }
}

/** Strong, crisp impact for each counted rep. */
export function hapticRep(level: HapticLevel): void {
  if (level === 'off') return;
  if (hasNativePlugin()) {
    void NativeFeedback.impact(REP_PRESETS[level]).catch(() => {});
    return;
  }
  webVibrate(WEB_REP[level]);
}

/** Three escalating impacts followed by a deep final pulse. */
export function hapticCompletion(level: HapticLevel): void {
  if (level === 'off') return;
  if (hasNativePlugin()) {
    void NativeFeedback.completion().catch(() => {});
    return;
  }
  const scale = WEB_LEVEL_SCALE[level];
  const pattern = [18, 42, 28, 42, 40, 42, 140].map((value, index) =>
    index % 2 === 0 ? Math.max(2, Math.round(value * scale)) : value,
  );
  webVibrate(pattern);
}

let lastTickAt = 0;

/** Fine detent tick for the goal dial. Coalesced so fast spins stay smooth. */
export function hapticTick(level: HapticLevel): void {
  if (level === 'off') return;
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now - lastTickAt < 28) return;
  lastTickAt = now;
  if (hasNativePlugin()) {
    void NativeFeedback.tick(TICK_PRESETS[level]).catch(() => {});
    return;
  }
  webVibrate(WEB_TICK[level]);
}

/** Firmer click when the dial settles on a number. */
export function hapticSnap(level: HapticLevel): void {
  if (level === 'off') return;
  if (hasNativePlugin()) {
    void NativeFeedback.snap(SNAP_PRESETS[level]).catch(() => {});
    return;
  }
  webVibrate(WEB_SNAP[level]);
}

/** UI action feedback, scaled by the chosen strength. */
export function hapticAction(level: HapticLevel, weight: ActionWeight): void {
  if (level === 'off') return;
  const preset = REP_PRESETS[level];
  const factor = weight === 'light' ? 0.52 : weight === 'medium' ? 0.74 : 0.96;
  if (hasNativePlugin()) {
    void NativeFeedback.impact({
      intensity: Math.max(0.2, Math.min(1, preset.intensity * factor)),
      sharpness: preset.sharpness,
    }).catch(() => {});
    return;
  }
  const base = weight === 'light' ? 8 : weight === 'medium' ? 14 : 22;
  webVibrate(Math.max(3, Math.round(base * WEB_LEVEL_SCALE[level])));
}

type AudioContextCtor = typeof AudioContext;
let webAudio: AudioContext | null = null;

function getWebAudio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (webAudio) return webAudio;
  const legacy = window as typeof window & { webkitAudioContext?: AudioContextCtor };
  const Ctor: AudioContextCtor | undefined = window.AudioContext ?? legacy.webkitAudioContext;
  if (!Ctor) return null;
  try {
    webAudio = new Ctor();
    return webAudio;
  } catch {
    return null;
  }
}

function playWebTone(
  ctx: AudioContext,
  frequency: number,
  start: number,
  duration: number,
  level: number,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(level, start + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.03);
}

function playWebSound(kind: SoundKind): void {
  const ctx = getWebAudio();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime + 0.002;
    if (kind === 'complete') {
      const notes = [1174.66, 1567.98, 1975.53, 2349.32];
      notes.forEach((frequency, index) => {
        playWebTone(ctx, frequency, now + index * 0.09, 0.55, 0.11);
        playWebTone(ctx, frequency * 2, now + index * 0.09, 0.25, 0.022);
      });
      return;
    }
    playWebTone(ctx, 1318.51, now, 0.09, 0.13);
    playWebTone(ctx, 1975.53, now, 0.06, 0.042);
  } catch {
    // Audio is optional. Ignore browser audio failures.
  }
}

export function soundRep(settings: Settings): void {
  if (!settings.sound) return;
  if (hasNativePlugin()) {
    void NativeFeedback.playSound({ kind: 'rep' }).catch(() => {});
    return;
  }
  playWebSound('rep');
}

export function soundComplete(settings: Settings): void {
  if (!settings.sound) return;
  if (hasNativePlugin()) {
    void NativeFeedback.playSound({ kind: 'complete' }).catch(() => {});
    return;
  }
  playWebSound('complete');
}

/** Preview used when sound is switched on. Also lifts the headphone-unplug mute. */
export function soundPreview(): void {
  if (hasNativePlugin()) {
    void NativeFeedback.playSound({ kind: 'preview', resume: true }).catch(() => {});
    return;
  }
  playWebSound('preview');
}

interface WakeLockSentinelLike {
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

let wakeSentinel: WakeLockSentinelLike | null = null;

export async function setKeepAwake(enabled: boolean): Promise<void> {
  if (hasNativePlugin()) {
    try {
      await NativeFeedback.setKeepAwake({ enabled });
    } catch {
      // Keep-awake is optional.
    }
    return;
  }

  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & {
          wakeLock?: { request: (type: string) => Promise<WakeLockSentinelLike> };
        })
      : null;
  if (!nav?.wakeLock || typeof nav.wakeLock.request !== 'function') return;

  try {
    if (enabled) {
      if (wakeSentinel) return;
      const sentinel = await nav.wakeLock.request('screen');
      wakeSentinel = sentinel;
      sentinel.addEventListener?.('release', () => {
        if (wakeSentinel === sentinel) wakeSentinel = null;
      });
    } else if (wakeSentinel) {
      const sentinel = wakeSentinel;
      wakeSentinel = null;
      await sentinel.release();
    }
  } catch {
    if (!enabled) wakeSentinel = null;
  }
}

export function initialCapabilities(): Capabilities {
  if (hasNativePlugin()) {
    return { haptics: 'core', sound: 'native', keepAwake: 'native', routeGuard: true };
  }
  const vibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  const legacy = typeof window !== 'undefined' ? (window as typeof window & { webkitAudioContext?: unknown }) : undefined;
  const audio = typeof window !== 'undefined' && (typeof window.AudioContext === 'function' || typeof legacy?.webkitAudioContext === 'function');
  const wakeNavigator =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { wakeLock?: { request?: unknown } })
      : undefined;
  const wake = typeof wakeNavigator?.wakeLock?.request === 'function';
  return {
    haptics: vibrate ? 'basic' : 'none',
    sound: audio ? 'web' : 'none',
    keepAwake: wake ? 'web' : 'none',
    routeGuard: false,
  };
}

export async function detectCapabilities(): Promise<Capabilities> {
  if (hasNativePlugin()) {
    try {
      const status = await NativeFeedback.getStatus();
      return {
        haptics: status.haptics === 'core' ? 'core' : 'basic',
        sound: status.sound ? 'native' : 'none',
        keepAwake: status.keepAwake ? 'native' : 'none',
        routeGuard: true,
      };
    } catch {
      return initialCapabilities();
    }
  }
  return initialCapabilities();
}
