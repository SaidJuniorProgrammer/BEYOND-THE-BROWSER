import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useApp } from '../../application/AppProvider';
import { SyncOperationType } from '../../data/remote/contracts';
import { colors, formatDateTime } from '../theme/theme';

const OP_LABELS: Record<SyncOperationType, string> = {
  CREATE_INCIDENT: 'Crear Nueva Incidencia',
  UPDATE_INCIDENT: 'Actualizar Incidencia',
  ADD_LOG: 'Registrar Bitácora Técnica',
};

export const SyncQueueScreen: React.FC = () => {
  const {
    apiBaseUrl,
    networkConnected,
    connectivityMode,
    lastSyncAt,
    syncQueue,
    isSyncing,
    syncNow,
    probeConnectivity,
    discardQueueItem,
  } = useApp();

  const [lastResultMsg, setLastResultMsg] = useState<string | null>(null);

  const handleManualSync = async () => {
    setLastResultMsg(null);
    const summary = await syncNow();
    if (summary.remoteReachable) {
      setLastResultMsg(
        `Sincronización completada: ${summary.pushedCount} operación(es) enviada(s)` +
          (summary.conflictsResolved > 0
            ? `, ${summary.conflictsResolved} conflicto(s) fusionado(s).`
            : '.')
      );
    } else {
      setLastResultMsg(
        summary.errorMessage ?? 'No fue posible contactar con el servidor remoto.'
      );
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Diagnóstico de Comunicación Distribuida</Text>
        <Text style={styles.helperText}>
          Diferenciación explícita entre conectividad física del dispositivo y disponibilidad del backend remoto (Pruebas P03 vs P09).
        </Text>

        <View style={styles.diagRow}>
          <Text style={styles.diagLabel}>Interfaz de Red (NetInfo):</Text>
          <Text
            style={[
              styles.diagValue,
              { color: networkConnected ? '#34D399' : '#F87171' },
            ]}
          >
            {networkConnected ? 'ACTIVA (Wi-Fi / Datos)' : 'SIN RED (Modo Avión)'}
          </Text>
        </View>

        <View style={styles.diagRow}>
          <Text style={styles.diagLabel}>Estado del Backend (/health):</Text>
          <Text
            style={[
              styles.diagValue,
              {
                color:
                  connectivityMode === 'ONLINE'
                    ? '#34D399'
                    : connectivityMode === 'BACKEND_UNAVAILABLE'
                    ? '#FBBF24'
                    : '#F87171',
              },
            ]}
          >
            {connectivityMode === 'ONLINE'
              ? 'DISPONIBLE (200 OK)'
              : connectivityMode === 'BACKEND_UNAVAILABLE'
              ? 'FUERA DE SERVICIO / TIMEOUT'
              : 'INACCESIBLE SIN RED'}
          </Text>
        </View>

        <View style={styles.diagRow}>
          <Text style={styles.diagLabel}>Última actualización (RF10):</Text>
          <Text style={styles.diagValue}>{formatDateTime(lastSyncAt)}</Text>
        </View>

        <Text style={styles.endpointText}>Endpoint: {apiBaseUrl}</Text>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => void handleManualSync()}
            disabled={isSyncing}
            style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.85 }]}
          >
            {isSyncing ? (
              <ActivityIndicator size="small" color="#0B1220" />
            ) : (
              <Text style={styles.primaryBtnText}>Sincronizar Ahora</Text>
            )}
          </Pressable>
          <Pressable
            onPress={() => void probeConnectivity()}
            style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.secondaryBtnText}>Probar Sonda</Text>
          </Pressable>
        </View>

        {lastResultMsg ? (
          <View style={styles.resultBox}>
            <Text style={styles.resultText}>{lastResultMsg}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>
          Cola Persistente de Operaciones ({syncQueue.length})
        </Text>
      </View>

      {syncQueue.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>Cola limpia — Todo sincronizado</Text>
          <Text style={styles.emptySubtitle}>
            No existen mutaciones locales pendientes. Si registra o modifica incidencias sin conexión o con el servidor apagado, aparecerán aquí protegidas con claves de idempotencia.
          </Text>
        </View>
      ) : (
        syncQueue.map((item, idx) => (
          <View key={item.id} style={styles.queueCard}>
            <View style={styles.queueTop}>
              <Text style={styles.queueOrder}>#{idx + 1} · {OP_LABELS[item.operationType]}</Text>
              <View
                style={[
                  styles.statusBadge,
                  {
                    backgroundColor:
                      item.status === 'failed' ? colors.dangerBg : colors.warningBg,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusBadgeText,
                    { color: item.status === 'failed' ? '#F87171' : '#FBBF24' },
                  ]}
                >
                  {item.status === 'failed' ? 'ERROR VALIDACIÓN' : 'PENDIENTE FIFO'}
                </Text>
              </View>
            </View>

            <Text style={styles.queueMeta}>Entidad ID: {item.entityId}</Text>
            <Text style={styles.queueMeta}>
              Idempotency-Key: {item.idempotencyKey}
            </Text>
            <Text style={styles.queueMeta}>
              Encolada: {formatDateTime(item.createdAt)} · Intentos: {item.attempts}
            </Text>

            {item.lastError ? (
              <Text style={styles.errorDetail}>Último aviso: {item.lastError}</Text>
            ) : null}

            <Pressable
              onPress={() => void discardQueueItem(item.id)}
              style={styles.discardBtn}
            >
              <Text style={styles.discardBtnText}>Descartar operación de la cola</Text>
            </Pressable>
          </View>
        ))
      )}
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
    marginBottom: 16,
  },
  sectionHeader: {
    marginBottom: 10,
  },
  sectionTitle: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 6,
  },
  helperText: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 12,
  },
  diagRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
  },
  diagLabel: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  diagValue: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  endpointText: {
    color: colors.textMuted,
    fontSize: 11.5,
    marginTop: 8,
    marginBottom: 12,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  primaryBtn: {
    flex: 1,
    backgroundColor: colors.accent,
    borderRadius: 9,
    paddingVertical: 11,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#0B1220',
    fontSize: 13,
    fontWeight: '800',
  },
  secondaryBtn: {
    backgroundColor: colors.bgElevated,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 14,
    paddingVertical: 11,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: colors.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  resultBox: {
    backgroundColor: colors.bgElevated,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginTop: 12,
  },
  resultText: {
    color: colors.textPrimary,
    fontSize: 12,
  },
  emptyCard: {
    backgroundColor: colors.bgCard,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
  },
  emptyTitle: {
    color: '#34D399',
    fontSize: 14.5,
    fontWeight: '800',
    marginBottom: 6,
  },
  emptySubtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  queueCard: {
    backgroundColor: colors.bgCard,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  queueTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  queueOrder: {
    color: colors.textPrimary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  queueMeta: {
    color: colors.textSecondary,
    fontSize: 11.5,
    marginBottom: 3,
  },
  errorDetail: {
    color: '#FCA5A5',
    fontSize: 11.5,
    marginTop: 6,
  },
  discardBtn: {
    marginTop: 10,
    alignSelf: 'flex-start',
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  discardBtnText: {
    color: '#FCA5A5',
    fontSize: 11,
    fontWeight: '700',
  },
});
