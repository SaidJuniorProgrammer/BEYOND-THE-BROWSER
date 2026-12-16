import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useApp } from '../../application/AppProvider';
import {
  IncidentStatus,
  LocalIncident,
  LocalIncidentLog,
} from '../../data/remote/contracts';
import { incidentRepository } from '../../data/repositories/incidentRepository';
import { ConnectivityBanner } from '../components/ConnectivityBanner';
import { RootStackParamList } from '../navigation/navigationTypes';
import {
  categoryLabels,
  colors,
  formatDateTime,
  getSyncBadgeMeta,
  severityColors,
  severityLabels,
  statusColors,
  statusLabels,
} from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'IncidentDetail'>;

const STATUS_OPTIONS: IncidentStatus[] = ['open', 'in_progress', 'resolved'];

export const IncidentDetailScreen: React.FC<Props> = ({ route, navigation }) => {
  const { incidentId } = route.params;
  const {
    incidents,
    updateIncident,
    addFieldLog,
    certifyIncidentStrictRemote,
  } = useApp();

  const [incident, setIncident] = useState<LocalIncident | null>(null);
  const [logs, setLogs] = useState<LocalIncidentLog[]>([]);
  const [noteInput, setNoteInput] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);
  const [savingLog, setSavingLog] = useState(false);
  const [certifying, setCertifying] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'queued' | 'degraded_error';
    text: string;
  } | null>(null);

  const loadDetail = useCallback(async () => {
    const detail = await incidentRepository.getLocalIncidentDetail(incidentId);
    setIncident(detail.incident);
    setLogs(detail.logs);
  }, [incidentId]);

  useEffect(() => {
    void loadDetail();
  }, [incidents, loadDetail]);

  if (!incident) {
    return (
      <View style={styles.container}>
        <ConnectivityBanner />
        <View style={styles.centerBox}>
          <Text style={styles.emptyText}>No se encontró la incidencia en SQLite local.</Text>
        </View>
      </View>
    );
  }

  const sevStyle = severityColors[incident.severity];
  const stStyle = statusColors[incident.status];
  const syncMeta = getSyncBadgeMeta(incident.syncStatus, incident.version);

  const handleStatusChange = async (nextStatus: IncidentStatus) => {
    if (nextStatus === incident.status) return;
    setSavingStatus(true);
    setFeedback(null);
    try {
      const outcome = await updateIncident(incident, { status: nextStatus });
      setFeedback({
        type: outcome.mode === 'CONFIRMED_REMOTE' ? 'success' : 'queued',
        text: outcome.notice,
      });
      await loadDetail();
    } catch (err: unknown) {
      setFeedback({
        type: 'degraded_error',
        text: err instanceof Error ? err.message : 'No se pudo actualizar el estado.',
      });
    } finally {
      setSavingStatus(false);
    }
  };

  const handleAddLog = async () => {
    if (!noteInput.trim()) return;
    setSavingLog(true);
    setFeedback(null);
    try {
      const outcome = await addFieldLog(incident, noteInput.trim());
      setNoteInput('');
      setFeedback({
        type: outcome.mode === 'CONFIRMED_REMOTE' ? 'success' : 'queued',
        text: outcome.notice,
      });
      await loadDetail();
    } catch (err: unknown) {
      setFeedback({
        type: 'degraded_error',
        text: err instanceof Error ? err.message : 'No se pudo registrar el reporte.',
      });
    } finally {
      setSavingLog(false);
    }
  };

  const handleStrictRemoteCertification = async () => {
    setCertifying(true);
    setFeedback(null);
    try {
      const res = await certifyIncidentStrictRemote(incident);
      setFeedback({
        type: 'success',
        text: `Certificación confirmada por el servidor central. Sello oficial emitido: ${res.auditCode}`,
      });
      await loadDetail();
    } catch (err: unknown) {
      setFeedback({
        type: 'degraded_error',
        text:
          err instanceof Error
            ? `OPERACIÓN NO CONFIRMADA (Degradación Controlada RF11): ${err.message}`
            : 'Operación rechazada por falta de confirmación del servidor.',
      });
    } finally {
      setCertifying(false);
    }
  };

  return (
    <View style={styles.container}>
      <ConnectivityBanner />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {feedback ? (
          <View
            style={[
              styles.feedbackCard,
              feedback.type === 'success' && styles.feedbackSuccess,
              feedback.type === 'queued' && styles.feedbackQueued,
              feedback.type === 'degraded_error' && styles.feedbackError,
            ]}
          >
            <Text style={styles.feedbackText}>{feedback.text}</Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <View style={styles.topHeader}>
            <Text style={styles.code}>{incident.code}</Text>
            <View style={[styles.badge, { backgroundColor: syncMeta.bg }]}>
              <Text style={[styles.badgeText, { color: syncMeta.fg }]}>{syncMeta.label}</Text>
            </View>
          </View>

          <Text style={styles.title}>{incident.title}</Text>
          <Text style={styles.site}>Estación / Sitio: {incident.siteName}</Text>

          <View style={styles.chipsRow}>
            <View style={[styles.chip, { backgroundColor: stStyle.bg }]}>
              <Text style={[styles.chipText, { color: stStyle.fg }]}>
                Estado: {statusLabels[incident.status]}
              </Text>
            </View>
            <View style={[styles.chip, { backgroundColor: sevStyle.bg }]}>
              <Text style={[styles.chipText, { color: sevStyle.fg }]}>
                Severidad: {severityLabels[incident.severity]}
              </Text>
            </View>
            <View style={styles.neutralChip}>
              <Text style={styles.neutralChipText}>
                {categoryLabels[incident.category]}
              </Text>
            </View>
          </View>

          <Text style={styles.sectionSubLabel}>Descripción Técnica</Text>
          <Text style={styles.bodyText}>{incident.description}</Text>

          <Text style={styles.sectionSubLabel}>Notas de Campo Acumuladas</Text>
          <Text style={styles.bodyText}>
            {incident.fieldNotes ? incident.fieldNotes : 'Sin observaciones registradas.'}
          </Text>

          <View style={styles.metaBox}>
            <Text style={styles.metaRowText}>
              Integridad de datos:{' '}
              {incident.syncStatus === 'synced'
                ? `Confirmado por servidor (versión v${incident.version})`
                : 'Almacenado localmente · Pendiente de confirmación por el servidor'}
            </Text>
            <Text style={styles.metaRowText}>Responsable: {incident.assignedToName}</Text>
            <Text style={styles.metaRowText}>
              Última modificación ({incident.updatedBy}): {formatDateTime(incident.updatedAt)}
            </Text>
            {incident.verifiedBySupervisor && (
              <Text style={[styles.metaRowText, { color: '#D8B4FE', fontWeight: '700' }]}>
                Sello de Auditoría Central: {incident.auditCode} ({formatDateTime(incident.verifiedAt)})
              </Text>
            )}
          </View>

          <Pressable
            onPress={() => navigation.navigate('IncidentForm', { incidentId: incident.id })}
            style={({ pressed }) => [styles.editBtn, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.editBtnText}>Editar Datos de la Incidencia</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Transición Rápida de Estado (Offline-First)</Text>
          <View style={styles.statusBtnsRow}>
            {STATUS_OPTIONS.map((opt) => {
              const active = incident.status === opt;
              return (
                <Pressable
                  key={opt}
                  disabled={savingStatus || active}
                  onPress={() => void handleStatusChange(opt)}
                  style={[styles.statusOptBtn, active && styles.statusOptBtnActive]}
                >
                  <Text
                    style={[
                      styles.statusOptText,
                      active && styles.statusOptTextActive,
                    ]}
                  >
                    {statusLabels[opt]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={[styles.card, { borderColor: colors.purple }]}>
          <Text style={styles.sectionTitle}>
            Certificación Oficial del Servidor (Confirmación Remota Estricta · RF11)
          </Text>
          <Text style={styles.helperText}>
            Esta acción solicita al servidor central un sello criptográfico de auditoría en vivo (no encolable offline). Si no hay Internet o el backend está caído, la operación se degrada de forma controlada sin reportar un éxito falso (Prueba P06).
          </Text>
          <Pressable
            onPress={() => void handleStrictRemoteCertification()}
            disabled={certifying}
            style={({ pressed }) => [styles.strictBtn, pressed && { opacity: 0.85 }]}
          >
            {certifying ? (
              <ActivityIndicator size="small" color="#F8FAFC" />
            ) : (
              <Text style={styles.strictBtnText}>
                {incident.verifiedBySupervisor
                  ? `Renovar Sello Remoto (${incident.auditCode})`
                  : 'Emitir Certificación Remota del Servidor'}
              </Text>
            )}
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Bitácora de Campo ({logs.length})</Text>
          <View style={styles.logFormRow}>
            <TextInput
              value={noteInput}
              onChangeText={setNoteInput}
              placeholder="Registrar medición o avance técnico..."
              placeholderTextColor={colors.textMuted}
              multiline
              style={styles.logInput}
            />
            <Pressable
              onPress={() => void handleAddLog()}
              disabled={savingLog || !noteInput.trim()}
              style={({ pressed }) => [
                styles.addLogBtn,
                (!noteInput.trim() || savingLog) && { opacity: 0.5 },
                pressed && { opacity: 0.8 },
              ]}
            >
              {savingLog ? (
                <ActivityIndicator size="small" color="#0B1220" />
              ) : (
                <Text style={styles.addLogBtnText}>Registrar</Text>
              )}
            </Pressable>
          </View>

          {logs.map((entry) => (
            <View key={entry.id} style={styles.logItem}>
              <View style={styles.logHeader}>
                <Text style={styles.logAuthor}>{entry.authorName}</Text>
                <View
                  style={[
                    styles.logSyncPill,
                    {
                      backgroundColor:
                        entry.syncStatus === 'synced' ? colors.successBg : colors.warningBg,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.logSyncText,
                      {
                        color:
                          entry.syncStatus === 'synced' ? '#34D399' : '#FBBF24',
                      },
                    ]}
                  >
                    {entry.syncStatus === 'synced' ? 'CONFIRMADO' : 'PENDIENTE'}
                  </Text>
                </View>
              </View>
              <Text style={styles.logMessage}>{entry.message}</Text>
              <Text style={styles.logDate}>{formatDateTime(entry.createdAt)}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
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
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  emptyText: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  feedbackCard: {
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  feedbackSuccess: {
    backgroundColor: colors.successBg,
    borderColor: colors.success,
  },
  feedbackQueued: {
    backgroundColor: colors.warningBg,
    borderColor: colors.warning,
  },
  feedbackError: {
    backgroundColor: colors.dangerBg,
    borderColor: colors.danger,
  },
  feedbackText: {
    color: colors.textPrimary,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 18,
  },
  card: {
    backgroundColor: colors.bgCard,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 15,
    marginBottom: 14,
  },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  code: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: '800',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  title: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 5,
  },
  site: {
    color: colors.textSecondary,
    fontSize: 13,
    marginBottom: 12,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 14,
  },
  chip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
  },
  chipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  neutralChip: {
    backgroundColor: colors.bgElevated,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
  },
  neutralChipText: {
    color: colors.textSecondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  sectionSubLabel: {
    color: colors.accent,
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 6,
    marginBottom: 4,
  },
  bodyText: {
    color: colors.textPrimary,
    fontSize: 13.5,
    lineHeight: 20,
    marginBottom: 10,
  },
  metaBox: {
    backgroundColor: colors.bgInput,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 9,
    padding: 11,
    marginTop: 4,
    gap: 4,
  },
  metaRowText: {
    color: colors.textSecondary,
    fontSize: 11.5,
  },
  editBtn: {
    marginTop: 12,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: 9,
    paddingVertical: 10,
    alignItems: 'center',
  },
  editBtnText: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: '700',
  },
  sectionTitle: {
    color: colors.textPrimary,
    fontSize: 14.5,
    fontWeight: '700',
    marginBottom: 8,
  },
  helperText: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 12,
  },
  statusBtnsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statusOptBtn: {
    flex: 1,
    backgroundColor: colors.bgElevated,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  statusOptBtnActive: {
    backgroundColor: colors.accentDark,
    borderColor: colors.accent,
  },
  statusOptText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  statusOptTextActive: {
    color: '#F8FAFC',
  },
  strictBtn: {
    backgroundColor: '#7E22CE',
    borderRadius: 9,
    paddingVertical: 11,
    alignItems: 'center',
  },
  strictBtnText: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '800',
  },
  logFormRow: {
    gap: 8,
    marginBottom: 14,
  },
  logInput: {
    backgroundColor: colors.bgInput,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 9,
    color: colors.textPrimary,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    minHeight: 62,
    textAlignVertical: 'top',
  },
  addLogBtn: {
    backgroundColor: colors.accent,
    borderRadius: 9,
    paddingVertical: 10,
    alignItems: 'center',
  },
  addLogBtnText: {
    color: '#0B1220',
    fontSize: 13,
    fontWeight: '800',
  },
  logItem: {
    borderTopColor: colors.border,
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 10,
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  logAuthor: {
    color: colors.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  logSyncPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  logSyncText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  logMessage: {
    color: colors.textSecondary,
    fontSize: 12.5,
    lineHeight: 18,
  },
  logDate: {
    color: colors.textMuted,
    fontSize: 11,
    marginTop: 4,
  },
});
