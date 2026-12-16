import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useApp } from '../../application/AppProvider';
import { colors, formatDateTime } from '../theme/theme';

export const ConnectivityBanner: React.FC = () => {
  const {
    connectivityMode,
    isSyncing,
    lastSyncAt,
    syncQueue,
    syncNow,
    lastBannerNotice,
    dismissNotice,
  } = useApp();

  const pendingCount = syncQueue.length;

  const statusMeta = (() => {
    switch (connectivityMode) {
      case 'ONLINE':
        return {
          bg: '#064E3B',
          border: '#10B981',
          dot: '#34D399',
          title: 'CONECTADO AL SERVIDOR',
          subtitle: `Última actualización: ${formatDateTime(lastSyncAt)}`,
        };
      case 'BACKEND_UNAVAILABLE':
        return {
          bg: '#451A03',
          border: '#F59E0B',
          dot: '#FBBF24',
          title: 'RED ACTIVA · SERVIDOR NO DISPONIBLE',
          subtitle: `Modo autónomo local · Última act.: ${formatDateTime(lastSyncAt)}`,
        };
      case 'OFFLINE':
        return {
          bg: '#450A0A',
          border: '#EF4444',
          dot: '#F87171',
          title: 'SIN CONEXIÓN A INTERNET (OFFLINE)',
          subtitle: `Operando desde SQLite · Última act.: ${formatDateTime(lastSyncAt)}`,
        };
      default:
        return {
          bg: '#1E293B',
          border: '#475569',
          dot: '#94A3B8',
          title: 'VERIFICANDO ESTADO DE RED...',
          subtitle: `Última actualización: ${formatDateTime(lastSyncAt)}`,
        };
    }
  })();

  return (
    <View>
      <View
        style={[
          styles.banner,
          { backgroundColor: statusMeta.bg, borderBottomColor: statusMeta.border },
        ]}
      >
        <View style={styles.leftCol}>
          <View style={styles.titleRow}>
            <View style={[styles.dot, { backgroundColor: statusMeta.dot }]} />
            <Text style={styles.titleText} numberOfLines={1}>
              {statusMeta.title}
            </Text>
          </View>
          <Text style={styles.subtitleText} numberOfLines={1}>
            {statusMeta.subtitle}
          </Text>
        </View>

        <View style={styles.rightCol}>
          {pendingCount > 0 && (
            <View style={styles.queueChip}>
              <Text style={styles.queueChipText}>Cola: {pendingCount}</Text>
            </View>
          )}
          <Pressable
            onPress={() => void syncNow()}
            disabled={isSyncing}
            style={({ pressed }) => [
              styles.syncBtn,
              pressed && { opacity: 0.75 },
            ]}
          >
            {isSyncing ? (
              <ActivityIndicator size="small" color="#F8FAFC" />
            ) : (
              <Text style={styles.syncBtnText}>
                {connectivityMode === 'ONLINE' ? 'Actualizar' : 'Reintentar'}
              </Text>
            )}
          </Pressable>
        </View>
      </View>

      {lastBannerNotice ? (
        <Pressable onPress={dismissNotice} style={styles.noticeBar}>
          <Text style={styles.noticeText}>{lastBannerNotice}</Text>
          <Text style={styles.noticeClose}>✕</Text>
        </Pressable>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  leftCol: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  titleText: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  subtitleText: {
    color: '#CBD5E1',
    fontSize: 10.5,
    marginTop: 2,
  },
  rightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  queueChip: {
    backgroundColor: '#78350F',
    borderColor: '#F59E0B',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  queueChipText: {
    color: '#FDE68A',
    fontSize: 10,
    fontWeight: '700',
  },
  syncBtn: {
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    borderColor: 'rgba(248, 250, 252, 0.3)',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    minWidth: 74,
    alignItems: 'center',
  },
  syncBtnText: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '700',
  },
  noticeBar: {
    backgroundColor: colors.bgElevated,
    borderBottomColor: colors.accent,
    borderBottomWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  noticeText: {
    color: colors.textPrimary,
    fontSize: 11.5,
    flex: 1,
  },
  noticeClose: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
    paddingHorizontal: 4,
  },
});
