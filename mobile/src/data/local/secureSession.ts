import * as SecureStore from 'expo-secure-store';
import { AuthSession } from '../remote/contracts';
import { deleteMetaValue, getMetaValue, setMetaValue } from './database';

const SESSION_KEY = 'fieldops_auth_session_v1';

async function canUseNativeSecureStore(): Promise<boolean> {
  try {
    return await SecureStore.isAvailableAsync();
  } catch {
    return false;
  }
}

export async function saveSecureSession(session: AuthSession): Promise<void> {
  const serialized = JSON.stringify(session);
  if (await canUseNativeSecureStore()) {
    await SecureStore.setItemAsync(SESSION_KEY, serialized);
  } else {
    // Fallback exclusively for web preview where Android Keystore/Keychain does not exist
    await setMetaValue(SESSION_KEY, serialized);
  }
}

export async function loadSecureSession(): Promise<AuthSession | null> {
  try {
    let raw: string | null = null;
    if (await canUseNativeSecureStore()) {
      raw = await SecureStore.getItemAsync(SESSION_KEY);
    } else {
      raw = await getMetaValue(SESSION_KEY);
    }
    if (!raw) return null;

    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.token || !parsed?.user?.id || !parsed?.expiresAt) {
      return null;
    }

    // Verify local expiration policy for offline boot (RF06)
    const expMs = Date.parse(parsed.expiresAt);
    if (!Number.isNaN(expMs) && expMs <= Date.now()) {
      await clearSecureSession();
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export async function clearSecureSession(): Promise<void> {
  try {
    if (await canUseNativeSecureStore()) {
      await SecureStore.deleteItemAsync(SESSION_KEY);
    }
  } catch {
    // ignore
  }
  await deleteMetaValue(SESSION_KEY);
}
