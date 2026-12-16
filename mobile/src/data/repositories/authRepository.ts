import {
  getMetaValue,
  recordObservabilityLog,
  setMetaValue,
  wipeUserOperationalData,
} from '../local/database';
import {
  clearSecureSession,
  loadSecureSession,
  saveSecureSession,
} from '../local/secureSession';
import { apiClient, normalizeBaseUrl } from '../remote/apiClient';
import { AuthSession } from '../remote/contracts';

const API_URL_META_KEY = 'api_base_url';
const ACTIVE_USER_META_KEY = 'active_user_id';

export const authRepository = {
  async getApiBaseUrl(): Promise<string> {
    const stored = await getMetaValue(API_URL_META_KEY);
    if (stored && stored.trim()) {
      return normalizeBaseUrl(stored);
    }
    return normalizeBaseUrl(process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:3000/api');
  },

  async setApiBaseUrl(rawUrl: string): Promise<string> {
    const normalized = normalizeBaseUrl(rawUrl);
    await setMetaValue(API_URL_META_KEY, normalized);
    const existing = await loadSecureSession();
    if (existing) {
      await saveSecureSession({ ...existing, apiBaseUrl: normalized });
    }
    await recordObservabilityLog('INFO', 'NETWORK', `URL base del servidor actualizada a ${normalized}`);
    return normalized;
  },

  /**
   * RF06 / Prueba P04: Restaura la sesión almacenada de forma segura sin requerir
   * conexión a Internet, respetando la política local de vigencia del token.
   */
  async restoreSessionOfflineFirst(): Promise<AuthSession | null> {
    const session = await loadSecureSession();
    if (!session) {
      return null;
    }
    const configuredUrl = await this.getApiBaseUrl();
    const hydrated: AuthSession = {
      ...session,
      apiBaseUrl: configuredUrl || session.apiBaseUrl,
    };
    await recordObservabilityLog(
      'INFO',
      'AUTH',
      `Sesión local restaurada en arranque autónomo para ${hydrated.user.email}.`
    );
    return hydrated;
  },

  async loginWithBackend(
    rawBaseUrl: string,
    email: string,
    password: string
  ): Promise<AuthSession> {
    const apiBaseUrl = await this.setApiBaseUrl(rawBaseUrl);
    const loginDto = await apiClient.login(apiBaseUrl, email, password);

    const previousUserId = await getMetaValue(ACTIVE_USER_META_KEY);
    if (previousUserId && previousUserId !== loginDto.user.id) {
      // RF12: Aislamiento estricto entre distintos usuarios del mismo dispositivo
      await wipeUserOperationalData();
    }

    const session: AuthSession = {
      token: loginDto.token,
      expiresAt: loginDto.expiresAt,
      user: loginDto.user,
      apiBaseUrl,
    };

    await saveSecureSession(session);
    await setMetaValue(ACTIVE_USER_META_KEY, loginDto.user.id);
    await recordObservabilityLog(
      'INFO',
      'AUTH',
      `Autenticación remota exitosa para ${loginDto.user.email} (${loginDto.user.role}).`
    );

    return session;
  },

  /**
   * RF12: Finaliza sesión revocando el token en el backend (si hay red disponible),
   * eliminando credenciales de SecureStore y limpiando los datos locales del usuario.
   */
  async logout(session: AuthSession | null): Promise<void> {
    if (session) {
      try {
        await apiClient.logout(session.apiBaseUrl, session.token);
      } catch {
        // Si el usuario cierra sesión sin conexión, se garantiza limpieza local inmediata
      }
    }

    await clearSecureSession();
    await wipeUserOperationalData();
    await recordObservabilityLog(
      'INFO',
      'AUTH',
      'Sesión finalizada: credenciales revocadas y almacenamiento local del usuario limpiado.'
    );
  },
};
