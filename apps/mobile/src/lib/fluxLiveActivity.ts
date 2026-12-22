import { NativeModules, Platform } from 'react-native';

export type FluxScanStatus = 'scanning' | 'idle' | 'alert' | 'paused';

export interface FluxLiveActivityPayload {
  workspaceName?: string;
  isScanning: boolean;
  scanTarget: string;
  scanDetail: string;
  itemsChecked?: number;
  itemsTotal?: number;
  alertCount?: number;
  status: FluxScanStatus;
  ladderLabel?: string;
}

interface FluxBridgeNative {
  isSupported(): Promise<boolean>;
  startOrUpdate(payload: FluxLiveActivityPayload): Promise<{ ok: boolean; mode?: string; reason?: string }>;
  end(): Promise<{ ok: boolean }>;
}

const nativeBridge: FluxBridgeNative | undefined =
  Platform.OS === 'ios' ? (NativeModules.FluxLiveActivityBridge as FluxBridgeNative | undefined) : undefined;

export function hasNativeDynamicIsland(): boolean {
  return Boolean(nativeBridge && typeof nativeBridge.startOrUpdate === 'function');
}

export async function isDynamicIslandSupported(): Promise<boolean> {
  if (!nativeBridge) return false;
  try {
    return await nativeBridge.isSupported();
  } catch {
    return false;
  }
}

export async function updateFluxDynamicIsland(
  payload: FluxLiveActivityPayload,
): Promise<{ ok: boolean; mode?: string; reason?: string }> {
  if (!nativeBridge) {
    return {
      ok: false,
      reason: 'Native WidgetKit/ActivityKit build required (Expo Go cannot mount the hardware Dynamic Island).',
    };
  }
  return nativeBridge.startOrUpdate({
    workspaceName: payload.workspaceName ?? 'Karm Enterprises',
    isScanning: payload.isScanning,
    scanTarget: payload.scanTarget,
    scanDetail: payload.scanDetail,
    itemsChecked: payload.itemsChecked ?? 0,
    itemsTotal: payload.itemsTotal ?? 0,
    alertCount: payload.alertCount ?? 0,
    status: payload.status,
    ladderLabel: payload.ladderLabel ?? 'L0 Normal',
  });
}

export async function endFluxDynamicIsland(): Promise<void> {
  if (!nativeBridge) return;
  try {
    await nativeBridge.end();
  } catch {
    // ignore shutdown errors
  }
}
