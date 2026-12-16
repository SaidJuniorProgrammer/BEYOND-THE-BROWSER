import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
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
  IncidentCategory,
  IncidentSeverity,
  IncidentStatus,
  LocalIncident,
} from '../../data/remote/contracts';
import { incidentRepository } from '../../data/repositories/incidentRepository';
import { ConnectivityBanner } from '../components/ConnectivityBanner';
import { RootStackParamList } from '../navigation/navigationTypes';
import {
  categoryLabels,
  colors,
  severityLabels,
  statusLabels,
} from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'IncidentForm'>;

const CATEGORIES: IncidentCategory[] = ['electrical', 'network', 'hydraulic', 'structural'];
const SEVERITIES: IncidentSeverity[] = ['low', 'medium', 'high', 'critical'];
const STATUSES: IncidentStatus[] = ['open', 'in_progress', 'resolved'];

export const IncidentFormScreen: React.FC<Props> = ({ route, navigation }) => {
  const editId = route.params?.incidentId;
  const { connectivityMode, createIncident, updateIncident } = useApp();

  const [existing, setExisting] = useState<LocalIncident | null>(null);
  const [title, setTitle] = useState('');
  const [siteName, setSiteName] = useState('');
  const [description, setDescription] = useState('');
  const [fieldNotes, setFieldNotes] = useState('');
  const [category, setCategory] = useState<IncidentCategory>('electrical');
  const [severity, setSeverity] = useState<IncidentSeverity>('high');
  const [status, setStatus] = useState<IncidentStatus>('open');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!editId) return;
    (async () => {
      const detail = await incidentRepository.getLocalIncidentDetail(editId);
      if (detail.incident) {
        const inc = detail.incident;
        setExisting(inc);
        setTitle(inc.title);
        setSiteName(inc.siteName);
        setDescription(inc.description);
        setFieldNotes(inc.fieldNotes);
        setCategory(inc.category);
        setSeverity(inc.severity);
        setStatus(inc.status);
      }
    })();
  }, [editId]);

  const handleSave = async () => {
    setErrorMsg(null);
    if (!title.trim() || !siteName.trim() || !description.trim()) {
      setErrorMsg('Complete los campos obligatorios: Título, Estación/Sitio y Descripción.');
      return;
    }

    setSaving(true);
    try {
      if (existing) {
        await updateIncident(existing, {
          title: title.trim(),
          siteName: siteName.trim(),
          description: description.trim(),
          fieldNotes: fieldNotes.trim(),
          category,
          severity,
          status,
        });
        navigation.goBack();
      } else {
        const outcome = await createIncident({
          title: title.trim(),
          siteName: siteName.trim(),
          description: description.trim(),
          fieldNotes: fieldNotes.trim(),
          category,
          severity,
          status,
        });
        navigation.replace('IncidentDetail', { incidentId: outcome.incident.id });
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No fue posible guardar la incidencia.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <ConnectivityBanner />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View
            style={[
              styles.modeInfoBox,
              {
                backgroundColor:
                  connectivityMode === 'ONLINE' ? colors.successBg : colors.warningBg,
                borderColor:
                  connectivityMode === 'ONLINE' ? colors.success : colors.warning,
              },
            ]}
          >
            <Text style={styles.modeInfoText}>
              {connectivityMode === 'ONLINE'
                ? 'Modo Conectado: la orden se enviará al servidor con clave de idempotencia para confirmación inmediata.'
                : 'Modo Autónomo Local: sin comunicación con el servidor. La orden se almacenará en SQLite y quedará en la cola pendiente de sincronización.'}
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>Título de la incidencia *</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Ej. Disparo de relé diferencial en barra 69kV"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />

            <Text style={styles.label}>Estación / Ubicación técnica *</Text>
            <TextInput
              value={siteName}
              onChangeText={setSiteName}
              placeholder="Ej. Subestación Santa Rosa - Bahía 3"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />

            <Text style={styles.label}>Categoría</Text>
            <View style={styles.selectorRow}>
              {CATEGORIES.map((cat) => (
                <Pressable
                  key={cat}
                  onPress={() => setCategory(cat)}
                  style={[styles.choiceBtn, category === cat && styles.choiceBtnActive]}
                >
                  <Text
                    style={[
                      styles.choiceText,
                      category === cat && styles.choiceTextActive,
                    ]}
                  >
                    {categoryLabels[cat]}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>Nivel de Severidad</Text>
            <View style={styles.selectorRow}>
              {SEVERITIES.map((sev) => (
                <Pressable
                  key={sev}
                  onPress={() => setSeverity(sev)}
                  style={[styles.choiceBtn, severity === sev && styles.choiceBtnActive]}
                >
                  <Text
                    style={[
                      styles.choiceText,
                      severity === sev && styles.choiceTextActive,
                    ]}
                  >
                    {severityLabels[sev]}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>Estado Operativo</Text>
            <View style={styles.selectorRow}>
              {STATUSES.map((st) => (
                <Pressable
                  key={st}
                  onPress={() => setStatus(st)}
                  style={[styles.choiceBtn, status === st && styles.choiceBtnActive]}
                >
                  <Text
                    style={[
                      styles.choiceText,
                      status === st && styles.choiceTextActive,
                    ]}
                  >
                    {statusLabels[st]}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>Descripción del evento *</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              multiline
              placeholder="Detalle síntomas, mediciones preliminares y alcance afectado..."
              placeholderTextColor={colors.textMuted}
              style={[styles.input, styles.textArea]}
            />

            <Text style={styles.label}>Notas de campo / Acciones aplicadas</Text>
            <TextInput
              value={fieldNotes}
              onChangeText={setFieldNotes}
              multiline
              placeholder="Maniobras ejecutadas en sitio o repuestos requeridos..."
              placeholderTextColor={colors.textMuted}
              style={[styles.input, styles.textArea]}
            />

            {errorMsg ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            ) : null}

            <Pressable
              onPress={() => void handleSave()}
              disabled={saving}
              style={({ pressed }) => [styles.saveBtn, pressed && { opacity: 0.85 }]}
            >
              {saving ? (
                <ActivityIndicator size="small" color="#0B1220" />
              ) : (
                <Text style={styles.saveBtnText}>
                  {existing
                    ? connectivityMode === 'ONLINE'
                      ? 'Guardar y Confirmar en Servidor'
                      : 'Guardar Localmente (Encolar Sync)'
                    : connectivityMode === 'ONLINE'
                    ? 'Registrar Orden en Servidor'
                    : 'Registrar Orden Offline en SQLite'}
                </Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
  modeInfoBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  modeInfoText: {
    color: colors.textPrimary,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  card: {
    backgroundColor: colors.bgCard,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 15,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 12.5,
    fontWeight: '700',
    marginTop: 10,
    marginBottom: 6,
  },
  input: {
    backgroundColor: colors.bgInput,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
    color: colors.textPrimary,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
  },
  textArea: {
    minHeight: 78,
    textAlignVertical: 'top',
  },
  selectorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  choiceBtn: {
    backgroundColor: colors.bgElevated,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  choiceBtnActive: {
    backgroundColor: colors.accentDark,
    borderColor: colors.accent,
  },
  choiceText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  choiceTextActive: {
    color: '#F8FAFC',
    fontWeight: '800',
  },
  errorBox: {
    backgroundColor: colors.dangerBg,
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: 9,
    padding: 10,
    marginTop: 14,
  },
  errorText: {
    color: '#FECACA',
    fontSize: 12,
  },
  saveBtn: {
    backgroundColor: colors.accent,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 16,
  },
  saveBtnText: {
    color: '#0B1220',
    fontSize: 14,
    fontWeight: '800',
  },
});
