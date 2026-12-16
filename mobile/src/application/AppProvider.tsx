import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { recordObservabilityLog } from '../data/local/database';
import { apiClient, RemoteApiError } from '../data/remote/apiClient';
import {
  AuthSession,
  ConnectivityMode,
  CreateIncidentInput,
  IncidentStatus,
  LocalIncident,
  SyncQueueItem,
  UpdateIncidentInput,
} from '../data/remote/contracts';
import { authRepository } from '../data/repositories/authRepository';
import {
  incidentRepository,
  MutationOutcome,
  SyncSummary,
} from '../data/repositories/incidentRepository';

interface AppContextValue {
  bootstrapping: boolean;
  session: AuthSession | null;
  apiBaseUrl: string;
  connectivityMode: ConnectivityMode;
  networkConnected: boolean;
  isSyncing: boolean;
  lastSyncAt: string | null;
  incidents: LocalIncident[];
  syncQueue: SyncQueueItem[];
  lastBannerNotice: string | null;
  dismissNotice: () => void;
  updateApiBaseUrl: (url: string) => Promise<boolean>;
  signIn: (url: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  syncNow: () => Promise<SyncSummary>;
  probeConnectivity: (overrideUrl?: string) => Promise<ConnectivityMode>;
  reloadLocalState: () => Promise<void>;
  createIncident: (input: CreateIncidentInput) => Promise<MutationOutcome>;
  updateIncident: (
    current: LocalIncident,
    patch: UpdateIncidentInput
  ) => Promise<MutationOutcome>;
  addFieldLog: (
    current: LocalIncident,
    message: string,
    nextStatus?: IncidentStatus
  ) => Promise<MutationOutcome>;
  certifyIncidentStrictRemote: (
    current: LocalIncident
  ) => Promise<{ incident: LocalIncident; auditCode: string }>;
  discardQueueItem: (queueId: string) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [bootstrapping, setBootstrapping] = useState(true);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [apiBaseUrl, setApiBaseUrl] = useState<string>(
    process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:3000/api'
  );
  const [networkConnected, setNetworkConnected] = useState<boolean>(true);
  const [connectivityMode, setConnectivityMode] = useState<ConnectivityMode>('CHECKING');
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [incidents, setIncidents] = useState<LocalIncident[]>([]);
  const [syncQueue, setSyncQueue] = useState<SyncQueueItem[]>([]);
  const [lastBannerNotice, setLastBannerNotice] = useState<string | null>(null);

  const syncingLockRef = useRef(false);
  const prevModeRef = useRef<ConnectivityMode>('CHECKING');
  const sessionRef = useRef<AuthSession | null>(null);
  const apiBaseUrlRef = useRef<string>(apiBaseUrl);

  sessionRef.current = session;
  apiBaseUrlRef.current = apiBaseUrl;

  const reloadLocalState = useCallback(async () => {
    const [localIncidents, localQueue, storedLastSync] = await Promise.all([
      incidentRepository.listLocalIncidents(),
      incidentRepository.listSyncQueue(),
      incidentRepository.getLastSyncTimestamp(),
    ]);
    setIncidents(localIncidents);
    setSyncQueue(localQueue);
    setLastSyncAt(storedLastSync);
  }, []);

  const probeConnectivity = useCallback(
    async (overrideUrl?: string): Promise<ConnectivityMode> => {
      const targetUrl = overrideUrl ?? apiBaseUrlRef.current;
      const netState = await NetInfo.fetch();
      const hasNetwork = netState.isConnected !== false;
      setNetworkConnected(hasNetwork);

      if (!hasNetwork) {
        setConnectivityMode('OFFLINE');
        return 'OFFLINE';
      }

      const health = await apiClient.probeHealth(targetUrl);
      const nextMode: ConnectivityMode = health.ok ? 'ONLINE' : 'BACKEND_UNAVAILABLE';
      setConnectivityMode(nextMode);
      return nextMode;
    },
    []
  );

  const signOut = useCallback(async () => {
    const activeSession = sessionRef.current;
    await authRepository.logout(activeSession);
    setSession(null);
    setIncidents([]);
    setSyncQueue([]);
    setLastSyncAt(null);
    setLastBannerNotice(null);
  }, []);

  const syncNow = useCallback(async (): Promise<SyncSummary> => {
    const activeSession = sessionRef.current;
    const targetUrl = apiBaseUrlRef.current;

    if (!activeSession) {
      return {
        remoteReachable: false,
        pushedCount: 0,
        failedCount: 0,
        conflictsResolved: 0,
        lastSyncAt,
      };
    }

    if (syncingLockRef.current) {
      return {
        remoteReachable: connectivityMode === 'ONLINE',
        pushedCount: 0,
        failedCount: 0,
        conflictsResolved: 0,
        lastSyncAt,
      };
    }

    syncingLockRef.current = true;
    setIsSyncing(true);
    try {
      const mode = await probeConnectivity(targetUrl);
      if (mode !== 'ONLINE') {
        await reloadLocalState();
        return {
          remoteReachable: false,
          pushedCount: 0,
          failedCount: 0,
          conflictsResolved: 0,
          lastSyncAt: await incidentRepository.getLastSyncTimestamp(),
          errorMessage:
            mode === 'OFFLINE'
              ? 'Dispositivo sin conexión a Internet. Mostrando datos locales.'
              : 'Red activa, pero el servidor remoto no está disponible.',
        };
      }

      const summary = await incidentRepository.synchronizeWithServer(
        targetUrl,
        activeSession.token
      );
      if (!summary.remoteReachable) {
        setConnectivityMode('BACKEND_UNAVAILABLE');
      } else {
        setConnectivityMode('ONLINE');
        if (summary.pushedCount > 0) {
          setLastBannerNotice(
            `Se sincronizaron ${summary.pushedCount} operación(es) pendiente(s) con el servidor.`
          );
        }
      }
      await reloadLocalState();
      return summary;
    } catch (err: unknown) {
      if (err instanceof RemoteApiError && err.kind === 'UNAUTHORIZED') {
        await signOut();
      }
      await reloadLocalState();
      return {
        remoteReachable: false,
        pushedCount: 0,
        failedCount: 0,
        conflictsResolved: 0,
        lastSyncAt: await incidentRepository.getLastSyncTimestamp(),
        errorMessage: err instanceof Error ? err.message : 'Error al sincronizar',
      };
    } finally {
      syncingLockRef.current = false;
      setIsSyncing(false);
    }
  }, [connectivityMode, lastSyncAt, probeConnectivity, reloadLocalState, signOut]);

  // 1. Cold boot initialization — strictly local first so Airplane Mode start is instantaneous (RF06 / P04)
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const storedUrl = await authRepository.getApiBaseUrl();
        const restoredSession = await authRepository.restoreSessionOfflineFirst();
        if (!mounted) return;

        setApiBaseUrl(storedUrl);
        apiBaseUrlRef.current = storedUrl;

        if (restoredSession) {
          setSession(restoredSession);
          sessionRef.current = restoredSession;
          await reloadLocalState();
        }
      } finally {
        if (mounted) {
          setBootstrapping(false);
        }
      }

      // Non-blocking background connectivity probe & auto-sync after UI has already rendered
      const detectedMode = await probeConnectivity();
      if (mounted && detectedMode === 'ONLINE' && sessionRef.current) {
        void syncNow();
      }
    })();

    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Real-time NetInfo listener + AppState foreground listener + periodic backend health recovery check (P03, P07, P09, P10)
  useEffect(() => {
    const unsubscribeNetInfo = NetInfo.addEventListener((state) => {
      const hasNet = state.isConnected !== false;
      setNetworkConnected(hasNet);
      if (!hasNet) {
        setConnectivityMode('OFFLINE');
        void recordObservabilityLog(
          'WARN',
          'NETWORK',
          'Pérdida de conectividad detectada en el dispositivo (Modo autónomo offline activo).'
        );
      } else {
        void probeConnectivity();
      }
    });

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void probeConnectivity();
      }
    });

    // Lightweight periodic probe when network is up so backend recovery (P10) is detected automatically
    const interval = setInterval(() => {
      if (sessionRef.current) {
        void probeConnectivity();
      }
    }, 12000);

    return () => {
      unsubscribeNetInfo();
      appStateSub.remove();
      clearInterval(interval);
    };
  }, [probeConnectivity]);

  // 3. Auto-sync when connectivity transitions back to ONLINE (P07 / P10)
  useEffect(() => {
    const prev = prevModeRef.current;
    prevModeRef.current = connectivityMode;
    if (
      connectivityMode === 'ONLINE' &&
      (prev === 'OFFLINE' || prev === 'BACKEND_UNAVAILABLE') &&
      sessionRef.current
    ) {
      void recordObservabilityLog(
        'INFO',
        'NETWORK',
        `Comunicación con el servidor restablecida (transición ${prev} -> ONLINE). Ejecutando sincronización.`
      );
      void syncNow();
    }
  }, [connectivityMode, syncNow]);

  const updateApiBaseUrl = useCallback(
    async (rawUrl: string): Promise<boolean> => {
      const saved = await authRepository.setApiBaseUrl(rawUrl);
      setApiBaseUrl(saved);
      apiBaseUrlRef.current = saved;
      if (sessionRef.current) {
        const updatedSession = { ...sessionRef.current, apiBaseUrl: saved };
        setSession(updatedSession);
        sessionRef.current = updatedSession;
      }
      const mode = await probeConnectivity(saved);
      if (mode === 'ONLINE' && sessionRef.current) {
        await syncNow();
      }
      return mode === 'ONLINE';
    },
    [probeConnectivity, syncNow]
  );

  const signIn = useCallback(
    async (rawUrl: string, email: string, password: string) => {
      const authenticated = await authRepository.loginWithBackend(rawUrl, email, password);
      setApiBaseUrl(authenticated.apiBaseUrl);
      apiBaseUrlRef.current = authenticated.apiBaseUrl;
      setSession(authenticated);
      sessionRef.current = authenticated;
      setConnectivityMode('ONLINE');
      await incidentRepository.synchronizeWithServer(
        authenticated.apiBaseUrl,
        authenticated.token
      );
      await reloadLocalState();
    },
    [reloadLocalState]
  );

  const createIncident = useCallback(
    async (input: CreateIncidentInput): Promise<MutationOutcome> => {
      if (!sessionRef.current) {
        throw new Error('No existe una sesión activa.');
      }
      const outcome = await incidentRepository.createIncidentOfflineFirst(
        apiBaseUrlRef.current,
        sessionRef.current.token,
        sessionRef.current.user,
        input,
        connectivityMode === 'ONLINE'
      );
      if (outcome.mode === 'QUEUED_OFFLINE' && networkConnected) {
        setConnectivityMode('BACKEND_UNAVAILABLE');
      }
      setLastBannerNotice(outcome.notice);
      await reloadLocalState();
      return outcome;
    },
    [connectivityMode, networkConnected, reloadLocalState]
  );

  const updateIncident = useCallback(
    async (
      current: LocalIncident,
      patch: UpdateIncidentInput
    ): Promise<MutationOutcome> => {
      if (!sessionRef.current) {
        throw new Error('No existe una sesión activa.');
      }
      const outcome = await incidentRepository.updateIncidentOfflineFirst(
        apiBaseUrlRef.current,
        sessionRef.current.token,
        sessionRef.current.user,
        current,
        patch,
        connectivityMode === 'ONLINE'
      );
      if (outcome.mode === 'QUEUED_OFFLINE' && networkConnected) {
        setConnectivityMode('BACKEND_UNAVAILABLE');
      }
      setLastBannerNotice(outcome.notice);
      await reloadLocalState();
      return outcome;
    },
    [connectivityMode, networkConnected, reloadLocalState]
  );

  const addFieldLog = useCallback(
    async (
      current: LocalIncident,
      message: string,
      nextStatus?: IncidentStatus
    ): Promise<MutationOutcome> => {
      if (!sessionRef.current) {
        throw new Error('No existe una sesión activa.');
      }
      const outcome = await incidentRepository.addFieldLogOfflineFirst(
        apiBaseUrlRef.current,
        sessionRef.current.token,
        sessionRef.current.user,
        current,
        message,
        nextStatus,
        connectivityMode === 'ONLINE'
      );
      if (outcome.mode === 'QUEUED_OFFLINE' && networkConnected) {
        setConnectivityMode('BACKEND_UNAVAILABLE');
      }
      setLastBannerNotice(outcome.notice);
      await reloadLocalState();
      return outcome;
    },
    [connectivityMode, networkConnected, reloadLocalState]
  );

  const certifyIncidentStrictRemote = useCallback(
    async (
      current: LocalIncident
    ): Promise<{ incident: LocalIncident; auditCode: string }> => {
      if (!sessionRef.current) {
        throw new Error('No existe una sesión activa.');
      }
      if (connectivityMode === 'OFFLINE') {
        await recordObservabilityLog(
          'WARN',
          'NETWORK',
          `Degradación controlada (P06): Intento de certificación remota en Modo Avión bloqueado para ${current.code}.`
        );
        throw new RemoteApiError(
          'NETWORK_OR_SERVER_DOWN',
          'Dispositivo sin conexión a Internet. La Certificación Oficial requiere confirmación en tiempo real del servidor central y no puede emitirse offline.'
        );
      }
      try {
        const result = await incidentRepository.requestStrictServerCertification(
          apiBaseUrlRef.current,
          sessionRef.current.token,
          current
        );
        setConnectivityMode('ONLINE');
        setLastBannerNotice(
          `Certificación remota confirmada por el servidor con sello ${result.auditCode}.`
        );
        await reloadLocalState();
        return result;
      } catch (err: unknown) {
        if (err instanceof RemoteApiError && err.isTransientConnectivityFailure) {
          setConnectivityMode(networkConnected ? 'BACKEND_UNAVAILABLE' : 'OFFLINE');
        }
        throw err;
      }
    },
    [connectivityMode, networkConnected, reloadLocalState]
  );

  const discardQueueItem = useCallback(
    async (queueId: string) => {
      await incidentRepository.discardQueueItem(queueId);
      await reloadLocalState();
    },
    [reloadLocalState]
  );

  const dismissNotice = useCallback(() => {
    setLastBannerNotice(null);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      bootstrapping,
      session,
      apiBaseUrl,
      connectivityMode,
      networkConnected,
      isSyncing,
      lastSyncAt,
      incidents,
      syncQueue,
      lastBannerNotice,
      dismissNotice,
      updateApiBaseUrl,
      signIn,
      signOut,
      syncNow,
      probeConnectivity,
      reloadLocalState,
      createIncident,
      updateIncident,
      addFieldLog,
      certifyIncidentStrictRemote,
      discardQueueItem,
    }),
    [
      addFieldLog,
      apiBaseUrl,
      bootstrapping,
      certifyIncidentStrictRemote,
      connectivityMode,
      createIncident,
      discardQueueItem,
      dismissNotice,
      incidents,
      isSyncing,
      lastBannerNotice,
      lastSyncAt,
      networkConnected,
      probeConnectivity,
      reloadLocalState,
      session,
      signIn,
      signOut,
      syncNow,
      syncQueue,
      updateApiBaseUrl,
      updateIncident,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp debe usarse dentro de <AppProvider>');
  }
  return ctx;
}
