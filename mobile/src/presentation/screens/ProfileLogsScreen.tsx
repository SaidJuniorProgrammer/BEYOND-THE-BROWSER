import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useApp } from '../../application/AppProvider';
import {
  clearObservabilityLogs,
  listObservabilityLogs,
} from '../../data/local/database';
import { ObservabilityLogEntry } from '../../data/remote/contracts';
import { colors, formatDateTime } from '../theme/theme';

type LogFilter = 'ALL' | 'SYNC' | 'NETWORK' | 'LOCAL_DB' | 'AUTH';

export const ProfileLogsScreen: React.FC = () => {
  const {
    session,
    apiBaseUrl,
    syncQueue,
    updateApiBaseUrl,
    signOut,
  } = useApp();

  const [urlInput, setUrlInput] = useState(apiBaseUrl);
  const [urlStatusMsg, setUrlStatusMsg] = useState<string | null>(null);
  const [logs, setLogs] = useState<ObservabilityLogEntry[]>([]);
  const [logFilter, setLogFilter] = useState<LogFilter>('ALL');

  useEffect(() => {
    setUrlInput(apiBaseUrl);
  }, [apiBaseUrl]);

  const refreshLogs = useCallback(async () => {
    const entries = await listObservabilityLogs(80);
    setLogs(entries);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refreshLogs();
    }, [refreshLogs])
  );

  const handleSaveUrl = async () => {
    setUrlStatusMsg(null);
    const reachable = await updateApiBaseUrl(urlInput);
    setUrlStatusMsg(
      reachable
        ? 'URL guardada. Servidor verificado y en línea.'
        : 'URL guardada. El servidor no responde actualmente (operando en modo local).'
    );
    await refreshLogs();
  };

  const handleClearLogs = async () => {
    await clearObservabilityLogs();
    await refreshLogs();
  };

  const performSignOut = async () => {
    await signOut();
  };

  const handleLogoutPress = () => {
    const warning =
      syncQueue.length > 0
        ? `Existen ${syncQueue.length} operación(es) pendiente(s) en la cola local que se eliminarán junto con los datos de sesión para proteger la privacidad en el dispositivo (RF12). ¿Desea cerrar sesión?`
        : 'Se revocarán las credenciales locales en SecureStore y se limpiarán los datos almacenados del usuario en el dispositivo (RF12). ¿Confirmar cierre de sesión?';

    if (Platform.OS === 'web') {
      void performSignOut();
      return;
    }

    Alert.alert('Cerrar Sesión Segura', warning, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Cerrar Sesión',
        style: 'destructive',
        onPress: () => void performSignOut(),
      },
    ]);
  };

  const visibleLogs =
    logFilter === 'ALL' ? logs : logs.filter((l) => l.category === logFilter);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Sesión y Seguridad del Operador</Text>
        <Text style={styles.infoLine}>Nombre: {session?.user.fullName}</Text>
        <Text style={styles.infoLine}>Correo: {session?.user.email}</Text>
        <Text style={styles.infoLine}>Unidad: {session?.user.unit}</Text>
        <Text style={styles.infoLine}>
          Rol: {session?.user.role === 'supervisor' ? 'Supervisor' : 'Técnico de Campo'}
        </Text>
        <Text style={styles.infoLine}>
          Vigencia de sesión offline hasta: {formatDateTime(session?.expiresAt)}
        </Text>
        <Text style={styles.securityHint}>
          Token JWT resguardado en Android Keystore mediante expo-secure-store (RNF07).
        </Text>

        <Pressable
          onPress={handleLogoutPress}
          style={({ pressed }) => [styles.logoutBtn, pressed && { opacity: 0.85 }]}
        >
          <Text style={styles.logoutBtnText}>
            Cerrar Sesión e Invalidar Datos Locales (RF12)
          </Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Configuración Dinámica del Servidor</Text>
        <Text style={styles.helperText}>
          Permite cambiar la IP/URL del backend sin reinstalar la APK (útil al cambiar de red Wi-Fi o para demostrar indisponibilidad y recuperación del servicio en P09 y P10).
        </Text>
        <TextInput
          value={urlInput}
          onChangeText={setUrlInput}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.input}
        />
        <Pressable
          onPress={() => void handleSaveUrl()}
          style={({ pressed }) => [styles.saveUrlBtn, pressed && { opacity: 0.85 }]}
        >
          <Text style={styles.saveUrlBtnText}>Aplicar Endpoint y Verificar</Text>
        </Pressable>
        {urlStatusMsg ? <Text style={styles.urlFeedback}>{urlStatusMsg}</Text> : null}
      </View>

      <View style={styles.card}>
        <View style={styles.logsHeaderRow}>
          <Text style={styles.sectionTitle}>
            Observabilidad Local ({visibleLogs.length})
          </Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable onPress={() => void refreshLogs()}>
              <Text style={styles.actionLink}>Refrescar</Text>
            </Pressable>
            <Pressable onPress={() => void handleClearLogs()}>
              <Text style={[styles.actionLink, { color: '#FCA5A5' }]}>Limpiar</Text>
            </Pressable>
          </View>
        </View>
        <Text style={styles.helperText}>
          Registros persistentes en SQLite de eventos de red, consultas locales y sincronización, sanitizados sin exponer tokens ni contraseñas (RNF10).
        </Text>

        <View style={styles.filterRow}>
          {(['ALL', 'SYNC', 'NETWORK', 'LOCAL_DB', 'AUTH'] as LogFilter[]).map((cat) => (
            <Pressable
              key={cat}
              onPress={() => setLogFilter(cat)}
              style={[styles.filterChip, logFilter === cat && styles.filterChipActive]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  logFilter === cat && styles.filterChipTextActive,
                ]}
              >
                {cat}
              </Text>
            </Pressable>
          ))}
        </View>

        {visibleLogs.length === 0 ? (
          <Text style={styles.emptyLogs}>No hay eventos registrados para este filtro.</Text>
        ) : (
          visibleLogs.map((entry) => (
            <View key={entry.id} style={styles.logRow}>
              <View style={styles.logTop}>
                <Text
                  style={[
                    styles.logLevel,
                    entry.level === 'ERROR' && { color: '#F87171' },
                    entry.level === 'WARN' && { color: '#FBBF24' },
                    entry.level === 'INFO' && { color: '#34D399' },
                  ]}
                >
                  [{entry.level}] {entry.category}
                </Text>
                <Text style={styles.logTime}>{formatDateTime(entry.createdAt)}</Text>
              </View>
              <Text style={styles.logMsg}>{entry.message}</Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgPrimary,
  },
  content: {
    padding: 16,
    paddingBottom: 36,
  },
  card: {
    backgroundColor: colors.bgCard,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 15,
    marginBottom: 14,
  },
  sectionTitle: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 8,
  },
  infoLine: {
    color: colors.textSecondary,
    fontSize: 13,
    marginBottom: 4,
  },
  securityHint: {
    color: colors.accent,
    fontSize: 11.5,
    marginTop: 6,
    marginBottom: 12,
  },
  logoutBtn: {
    backgroundColor: colors.dangerBg,
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: 9,
    paddingVertical: 11,
    alignItems: 'center',
  },
  logoutBtnText: {
    color: '#FECACA',
    fontSize: 12.5,
    fontWeight: '800',
  },
  helperText: {
    color: colors.textSecondary,
    fontSize: 11.5,
    lineHeight: 17,
    marginBottom: 10,
  },
  input: {
    backgroundColor: colors.bgInput,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 9,
    color: colors.textPrimary,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  saveUrlBtn: {
    backgroundColor: colors.accent,
    borderRadius: 9,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 10,
  },
  saveUrlBtnText: {
    color: '#0B1220',
    fontSize: 13,
    fontWeight: '800',
  },
  urlFeedback: {
    color: colors.accent,
    fontSize: 12,
    marginTop: 8,
  },
  logsHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actionLink: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '700',
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  filterChip: {
    backgroundColor: colors.bgElevated,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  filterChipActive: {
    backgroundColor: colors.accentDark,
    borderColor: colors.accent,
  },
  filterChipText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  filterChipTextActive: {
    color: '#F8FAFC',
  },
  emptyLogs: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 8,
  },
  logRow: {
    borderTopColor: colors.border,
    borderTopWidth: 1,
    paddingTop: 8,
    marginTop: 8,
  },
  logTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  logLevel: {
    fontSize: 11,
    fontWeight: '800',
  },
  logTime: {
    color: colors.textMuted,
    fontSize: 10.5,
  },
  logMsg: {
    color: colors.textPrimary,
    fontSize: 12,
    lineHeight: 17,
  },
});
