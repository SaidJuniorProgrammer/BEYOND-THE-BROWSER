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
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../../application/AppProvider';
import { apiClient, normalizeBaseUrl } from '../../data/remote/apiClient';
import { colors } from '../theme/theme';

export const LoginScreen: React.FC = () => {
  const { apiBaseUrl, signIn, connectivityMode, probeConnectivity } = useApp();

  const [serverUrl, setServerUrl] = useState(apiBaseUrl);
  const [email, setEmail] = useState('tecnico@fieldops.ec');
  const [password, setPassword] = useState('FieldOps2026!');
  const [loading, setLoading] = useState(false);
  const [probing, setProbing] = useState(false);
  const [probeMessage, setProbeMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setServerUrl(apiBaseUrl);
  }, [apiBaseUrl]);

  const handleTestServer = async () => {
    setProbing(true);
    setProbeMessage(null);
    setErrorMessage(null);
    try {
      const normalized = normalizeBaseUrl(serverUrl);
      const started = Date.now();
      const health = await apiClient.probeHealth(normalized);
      const elapsed = Date.now() - started;
      await probeConnectivity(normalized);
      if (health.ok) {
        setProbeMessage(`Servidor operativo en ${normalized} (${elapsed} ms).`);
      } else {
        setProbeMessage(`No hubo respuesta válida desde ${normalized}/health.`);
      }
    } finally {
      setProbing(false);
    }
  };

  const handleLogin = async () => {
    setErrorMessage(null);
    setProbeMessage(null);
    if (!email.trim() || !password) {
      setErrorMessage('Ingrese correo electrónico y contraseña.');
      return;
    }

    setLoading(true);
    try {
      await signIn(serverUrl, email.trim(), password);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'No fue posible iniciar sesión contra el servidor.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.headerBox}>
            <View style={styles.logoBadge}>
              <Text style={styles.logoBadgeText}>FO</Text>
            </View>
            <Text style={styles.appTitle}>FieldOps Resilience</Text>
            <Text style={styles.appSubtitle}>
              Gestión distribuida de operaciones técnicas de campo con autonomía Offline-First
            </Text>
          </View>

          <View style={styles.statusChipRow}>
            <View
              style={[
                styles.netPill,
                {
                  backgroundColor:
                    connectivityMode === 'ONLINE'
                      ? colors.successBg
                      : connectivityMode === 'OFFLINE'
                      ? colors.dangerBg
                      : colors.warningBg,
                },
              ]}
            >
              <Text style={styles.netPillText}>
                {connectivityMode === 'ONLINE'
                  ? 'Servidor alcanzable'
                  : connectivityMode === 'OFFLINE'
                  ? 'Dispositivo sin Internet (Modo Avión)'
                  : 'Red activa · Verifique URL o estado del backend'}
              </Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>1. Punto de Enlace del Backend</Text>
            <Text style={styles.helperText}>
              En teléfono Android físico use la IP LAN Wi-Fi de su PC (ej. http://192.168.1.15:3000/api). En emulador Android use http://10.0.2.2:3000/api.
            </Text>
            <TextInput
              value={serverUrl}
              onChangeText={setServerUrl}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              placeholder="http://192.168.1.15:3000/api"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
            <Pressable
              onPress={() => void handleTestServer()}
              disabled={probing}
              style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.8 }]}
            >
              {probing ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <Text style={styles.secondaryBtnText}>Verificar disponibilidad (/api/health)</Text>
              )}
            </Pressable>
            {probeMessage ? <Text style={styles.probeInfo}>{probeMessage}</Text> : null}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>2. Credenciales del Operador</Text>

            <View style={styles.quickAccountsRow}>
              <Pressable
                onPress={() => {
                  setEmail('tecnico@fieldops.ec');
                  setPassword('FieldOps2026!');
                }}
                style={styles.quickBtn}
              >
                <Text style={styles.quickBtnText}>Cargar Técnico</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setEmail('supervisor@fieldops.ec');
                  setPassword('Supervisor2026!');
                }}
                style={styles.quickBtn}
              >
                <Text style={styles.quickBtnText}>Cargar Supervisor</Text>
              </Pressable>
            </View>

            <Text style={styles.label}>Correo corporativo</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              placeholder="tecnico@fieldops.ec"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />

            <Text style={styles.label}>Contraseña</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="••••••••"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />

            {errorMessage ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            ) : null}

            <Pressable
              onPress={() => void handleLogin()}
              disabled={loading}
              style={({ pressed }) => [
                styles.primaryBtn,
                (pressed || loading) && { opacity: 0.85 },
              ]}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#0B1220" />
              ) : (
                <Text style={styles.primaryBtnText}>Autenticar e Inicializar Datos Locales</Text>
              )}
            </Pressable>

            <Text style={styles.footnote}>
              Nota Offline-First: el primer inicio de sesión valida sus credenciales con el backend y descarga los datos operativos en SQLite local. Una vez inicializada la sesión, podrá cerrar y abrir la app sin conexión a Internet.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bgPrimary,
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 36,
  },
  headerBox: {
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 14,
  },
  logoBadge: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.accentDark,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    borderColor: colors.accent,
    borderWidth: 1.5,
  },
  logoBadgeText: {
    color: '#F8FAFC',
    fontSize: 22,
    fontWeight: '900',
  },
  appTitle: {
    color: colors.textPrimary,
    fontSize: 23,
    fontWeight: '800',
  },
  appSubtitle: {
    color: colors.textSecondary,
    fontSize: 12.5,
    textAlign: 'center',
    marginTop: 5,
    lineHeight: 18,
  },
  statusChipRow: {
    alignItems: 'center',
    marginBottom: 14,
  },
  netPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderColor: colors.border,
    borderWidth: 1,
  },
  netPillText: {
    color: colors.textPrimary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  card: {
    backgroundColor: colors.bgCard,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
  },
  sectionTitle: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 6,
  },
  helperText: {
    color: colors.textSecondary,
    fontSize: 11.5,
    lineHeight: 17,
    marginBottom: 10,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 6,
  },
  input: {
    backgroundColor: colors.bgInput,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
    color: colors.textPrimary,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  secondaryBtn: {
    marginTop: 10,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: colors.accent,
    fontSize: 12.5,
    fontWeight: '700',
  },
  probeInfo: {
    color: colors.accent,
    fontSize: 11.5,
    marginTop: 8,
  },
  quickAccountsRow: {
    flexDirection: 'row',
    gap: 8,
    marginVertical: 8,
  },
  quickBtn: {
    flex: 1,
    backgroundColor: colors.bgElevated,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  quickBtnText: {
    color: colors.textPrimary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  errorBox: {
    backgroundColor: colors.dangerBg,
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
  },
  errorText: {
    color: '#FECACA',
    fontSize: 12,
    lineHeight: 17,
  },
  primaryBtn: {
    backgroundColor: colors.accent,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 14,
  },
  primaryBtnText: {
    color: '#0B1220',
    fontSize: 14,
    fontWeight: '800',
  },
  footnote: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 12,
  },
});
