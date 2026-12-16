import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { CompositeScreenProps } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useApp } from '../../application/AppProvider';
import { IncidentCard } from '../components/IncidentCard';
import { MainTabParamList, RootStackParamList } from '../navigation/navigationTypes';
import { colors, formatDateTime } from '../theme/theme';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'DashboardTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

export const DashboardScreen: React.FC<Props> = ({ navigation }) => {
  const {
    session,
    incidents,
    syncQueue,
    lastSyncAt,
    connectivityMode,
    isSyncing,
    syncNow,
  } = useApp();

  const totalCount = incidents.length;
  const openCount = incidents.filter((i) => i.status === 'open').length;
  const inProgressCount = incidents.filter((i) => i.status === 'in_progress').length;
  const criticalCount = incidents.filter((i) => i.severity === 'critical').length;
  const pendingLocalCount = incidents.filter((i) => i.syncStatus !== 'synced').length;

  const priorityIncidents = incidents.slice(0, 3);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={isSyncing}
          onRefresh={() => void syncNow()}
          tintColor={colors.accent}
        />
      }
    >
      <View style={styles.welcomeCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.greeting}>
            Operador: {session?.user.fullName ?? 'Técnico'}
          </Text>
          <Text style={styles.unitText}>
            {session?.user.unit} · Rol:{' '}
            {session?.user.role === 'supervisor' ? 'Supervisor' : 'Técnico de Campo'}
          </Text>
        </View>
        <Pressable
          onPress={() => navigation.navigate('IncidentForm')}
          style={({ pressed }) => [styles.newBtn, pressed && { opacity: 0.85 }]}
        >
          <Text style={styles.newBtnText}>+ Nueva Orden</Text>
        </Pressable>
      </View>

      <View style={styles.syncStatusCard}>
        <Text style={styles.syncCardLabel}>ESTADO DE SINCRONIZACIÓN Y AUTONOMÍA</Text>
        <Text style={styles.syncTimestamp}>
          Última actualización exitosa: {formatDateTime(lastSyncAt)}
        </Text>
        <Text style={styles.syncDetail}>
          {connectivityMode === 'ONLINE'
            ? 'Comunicación activa con el servidor central. Lectura y escritura confirmadas en tiempo real.'
            : connectivityMode === 'BACKEND_UNAVAILABLE'
            ? 'Internet del dispositivo activo, pero el backend no responde. Consultas servidas desde SQLite local y cambios protegidos en cola.'
            : 'Dispositivo sin conexión (Modo Avión / Sin Red). Operando 100% sobre base de datos SQLite local.'}
        </Text>

        <View style={styles.syncActionsRow}>
          <Pressable
            onPress={() => void syncNow()}
            disabled={isSyncing}
            style={({ pressed }) => [styles.syncPrimaryBtn, pressed && { opacity: 0.8 }]}
          >
            {isSyncing ? (
              <ActivityIndicator size="small" color="#0B1220" />
            ) : (
              <Text style={styles.syncPrimaryBtnText}>Sincronizar con Servidor</Text>
            )}
          </Pressable>
          <Pressable
            onPress={() => navigation.navigate('SyncQueueTab')}
            style={({ pressed }) => [styles.syncSecondaryBtn, pressed && { opacity: 0.8 }]}
          >
            <Text style={styles.syncSecondaryBtnText}>
              Ver Cola ({syncQueue.length})
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.kpiGrid}>
        <Pressable
          onPress={() => navigation.navigate('IncidentsTab', { initialFilter: 'all' })}
          style={styles.kpiBox}
        >
          <Text style={styles.kpiValue}>{totalCount}</Text>
          <Text style={styles.kpiLabel}>En SQLite Local</Text>
        </Pressable>
        <Pressable
          onPress={() => navigation.navigate('IncidentsTab', { initialFilter: 'open' })}
          style={styles.kpiBox}
        >
          <Text style={[styles.kpiValue, { color: '#F87171' }]}>{openCount}</Text>
          <Text style={styles.kpiLabel}>Abiertas</Text>
        </Pressable>
        <Pressable
          onPress={() =>
            navigation.navigate('IncidentsTab', { initialFilter: 'in_progress' })
          }
          style={styles.kpiBox}
        >
          <Text style={[styles.kpiValue, { color: colors.accent }]}>{inProgressCount}</Text>
          <Text style={styles.kpiLabel}>En Progreso</Text>
        </Pressable>
        <Pressable
          onPress={() => navigation.navigate('IncidentsTab', { initialFilter: 'pending' })}
          style={styles.kpiBox}
        >
          <Text style={[styles.kpiValue, { color: '#FBBF24' }]}>
            {pendingLocalCount} ({criticalCount} crít.)
          </Text>
          <Text style={styles.kpiLabel}>Pendientes Sync</Text>
        </Pressable>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Órdenes Recientes en Dispositivo</Text>
        <Pressable onPress={() => navigation.navigate('IncidentsTab')}>
          <Text style={styles.linkText}>Ver todas ({totalCount})</Text>
        </Pressable>
      </View>

      {priorityIncidents.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>Sin incidencias almacenadas localmente</Text>
          <Text style={styles.emptySubtitle}>
            Conéctese al servidor para descargar órdenes o registre una nueva incidencia en campo.
          </Text>
        </View>
      ) : (
        priorityIncidents.map((item) => (
          <IncidentCard
            key={item.id}
            incident={item}
            onPress={() => navigation.navigate('IncidentDetail', { incidentId: item.id })}
          />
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
    paddingBottom: 32,
  },
  welcomeCard: {
    backgroundColor: colors.bgCard,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  greeting: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  unitText: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 3,
  },
  newBtn: {
    backgroundColor: colors.accent,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 9,
  },
  newBtnText: {
    color: '#0B1220',
    fontSize: 12.5,
    fontWeight: '800',
  },
  syncStatusCard: {
    backgroundColor: colors.bgElevated,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
  },
  syncCardLabel: {
    color: colors.accent,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  syncTimestamp: {
    color: colors.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
    marginBottom: 5,
  },
  syncDetail: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 12,
  },
  syncActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  syncPrimaryBtn: {
    flex: 1,
    backgroundColor: colors.accent,
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: 'center',
  },
  syncPrimaryBtnText: {
    color: '#0B1220',
    fontSize: 12.5,
    fontWeight: '800',
  },
  syncSecondaryBtn: {
    backgroundColor: colors.bgCard,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    alignItems: 'center',
  },
  syncSecondaryBtnText: {
    color: colors.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 18,
  },
  kpiBox: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: colors.bgCard,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 13,
  },
  kpiValue: {
    color: colors.textPrimary,
    fontSize: 20,
    fontWeight: '800',
  },
  kpiLabel: {
    color: colors.textSecondary,
    fontSize: 11.5,
    marginTop: 3,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  linkText: {
    color: colors.accent,
    fontSize: 12.5,
    fontWeight: '700',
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
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  emptySubtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    textAlign: 'center',
  },
});
