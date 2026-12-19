"use client";

import type { AndroidAlarmItem } from "./model";

export type AndroidPermissions = {
  overlay: boolean;
  exactAlarm: boolean;
  mic: boolean;
  batteryIgnored: boolean;
};

export type NativeSpeechEvent = {
  type: "start" | "result" | "error" | "end";
  finalText?: string;
  interimText?: string;
  error?: string;
};

export interface MyMuslimAndroidInterface {
  isAndroidApp?: () => boolean;
  getPermissions?: () => string;
  requestOverlayPermission?: () => void;
  requestExactAlarmPermission?: () => void;
  requestMicPermission?: () => void;
  requestBatteryOptimizationExemption?: () => void;
  syncSchedules?: (payloadJson: string) => void;
  startLockNow?: (reason: string) => void;
  unlockPhone?: () => void;
  openEmergencyDialer?: (number: string) => void;
  startNativeSpeech?: (lang: string) => void;
  stopNativeSpeech?: () => void;
}

declare global {
  interface Window {
    MyMuslimAndroid?: MyMuslimAndroidInterface;
    __myMuslimDispatchSpeech?: (event: NativeSpeechEvent) => void;
  }
}

export const NATIVE_SPEECH_EVENT = "mymuslim:native-speech";

export function getAndroidBridge(): MyMuslimAndroidInterface | null {
  if (typeof window === "undefined") return null;
  const bridge = window.MyMuslimAndroid;
  if (!bridge) return null;
  try {
    if (typeof bridge.isAndroidApp === "function" && !bridge.isAndroidApp()) {
      return null;
    }
  } catch {
    return null;
  }
  return bridge;
}

export function hasNativeSpeechBridge(): boolean {
  const bridge = getAndroidBridge();
  return Boolean(bridge?.startNativeSpeech && bridge?.stopNativeSpeech);
}

export function readAndroidPermissions(): AndroidPermissions | null {
  const bridge = getAndroidBridge();
  if (!bridge?.getPermissions) return null;
  try {
    const parsed = JSON.parse(bridge.getPermissions()) as Partial<AndroidPermissions>;
    return {
      overlay: Boolean(parsed.overlay),
      exactAlarm: Boolean(parsed.exactAlarm),
      mic: Boolean(parsed.mic),
      batteryIgnored: Boolean(parsed.batteryIgnored),
    };
  } catch {
    return null;
  }
}

export function syncAndroidSchedules(
  alarms: AndroidAlarmItem[],
  emergencyNumber: string,
): boolean {
  const bridge = getAndroidBridge();
  if (!bridge?.syncSchedules) return false;
  try {
    bridge.syncSchedules(JSON.stringify({ alarms, emergencyNumber }));
    return true;
  } catch {
    return false;
  }
}

export function triggerEmergencyCall(number: string) {
  const clean = number.replace(/[^0-9+*#]/g, "") || "999";
  const bridge = getAndroidBridge();
  if (bridge?.openEmergencyDialer) {
    try {
      bridge.openEmergencyDialer(clean);
      return;
    } catch {
      /* fall back to tel: link */
    }
  }
  if (typeof window !== "undefined") {
    window.location.href = `tel:${clean}`;
  }
}

export function installNativeSpeechDispatcher() {
  if (typeof window === "undefined") return;
  if (window.__myMuslimDispatchSpeech) return;
  window.__myMuslimDispatchSpeech = (detail: NativeSpeechEvent) => {
    window.dispatchEvent(new CustomEvent(NATIVE_SPEECH_EVENT, { detail }));
  };
}
