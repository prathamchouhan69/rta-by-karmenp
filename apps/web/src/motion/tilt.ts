import { MAX_POINTER_TILT_DEG, MAX_SENSOR_TILT_DEG } from './tokens';

export interface TiltAngles {
  rotateX: number;
  rotateY: number;
}

export function clampTilt(deg: number, maxDeg: number): number {
  if (!Number.isFinite(deg)) return 0;
  return Math.max(-maxDeg, Math.min(maxDeg, deg));
}

/**
 * Pure pointer/touch-lean tilt calculation from normalized [-1, 1] card coordinates.
 * Bounded strictly to <= MAX_POINTER_TILT_DEG (12 deg).
 */
export function computePointerTilt(
  normX: number,
  normY: number,
  maxDeg = MAX_POINTER_TILT_DEG,
): TiltAngles {
  const cap = Math.min(MAX_POINTER_TILT_DEG, Math.max(0, maxDeg));
  const cx = Math.max(-1, Math.min(1, normX));
  const cy = Math.max(-1, Math.min(1, normY));
  return {
    rotateX: clampTilt(-cy * cap, cap),
    rotateY: clampTilt(cx * cap, cap),
  };
}

/**
 * Low-pass filter for gyroscope orientation readings, strictly clamped to <= 6 deg.
 */
export function lowPassSensorTilt(
  previous: TiltAngles,
  betaDeg: number,
  gammaDeg: number,
  alpha = 0.14,
): TiltAngles {
  const targetX = clampTilt((betaDeg - 45) * 0.15, MAX_SENSOR_TILT_DEG);
  const targetY = clampTilt(gammaDeg * 0.15, MAX_SENSOR_TILT_DEG);
  const a = Math.max(0.01, Math.min(1, alpha));
  return {
    rotateX: clampTilt(previous.rotateX + a * (targetX - previous.rotateX), MAX_SENSOR_TILT_DEG),
    rotateY: clampTilt(previous.rotateY + a * (targetY - previous.rotateY), MAX_SENSOR_TILT_DEG),
  };
}

export async function requestGyroPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (typeof window === 'undefined' || typeof window.DeviceOrientationEvent === 'undefined') {
    return 'unsupported';
  }
  const doe = window.DeviceOrientationEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>;
  };
  if (typeof doe.requestPermission === 'function') {
    try {
      return await doe.requestPermission();
    } catch {
      return 'denied';
    }
  }
  return 'granted';
}
