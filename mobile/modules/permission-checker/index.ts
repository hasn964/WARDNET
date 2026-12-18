// JS wrapper for the read-only native permission scanner (Android only).
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

export type SpecialAccess = 'accessibility' | 'overlay' | 'deviceAdmin' | 'notificationListener';

export type InstalledApp = {
  appName: string;
  packageName: string;
  icon: string; // base64 PNG, may be empty
  permissions: string[]; // GRANTED permissions only, e.g. "android.permission.READ_SMS"
  special: SpecialAccess[];
};

type NativeApi = {
  getInstalledApps(): Promise<InstalledApp[]>;
  openAppSettings(packageName: string): boolean;
};

const native: NativeApi | null =
  Platform.OS === 'android' ? requireOptionalNativeModule<NativeApi>('PermissionChecker') : null;

/** The device is Android. */
export const isAndroid = Platform.OS === 'android';
/** The native module is in this build (false in Expo Go: a development build is needed). */
export const isNativeAvailable = native != null;

export async function getInstalledApps(): Promise<InstalledApp[]> {
  if (!native) throw new Error('NATIVE_MISSING');
  return native.getInstalledApps();
}

/** Opens the system "App info" screen so the user can change permissions there. */
export function openAppSettings(packageName: string): void {
  native?.openAppSettings(packageName);
}
