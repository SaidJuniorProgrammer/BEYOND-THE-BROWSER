import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LocalIncident } from '../../data/remote/contracts';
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

interface Props {
  incident: LocalIncident;
  onPress: () => void;
}

export const IncidentCard: React.FC<Props> = ({ incident, onPress }) => {
  const sevStyle = severityColors[incident.severity];
  const stStyle = statusColors[incident.status];
  const syncMeta = getSyncBadgeMeta(incident.syncStatus, incident.version);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.88 }]}
    >
      <View style={styles.topRow}>
        <Text style={styles.codeText}>{incident.code}</Text>
        <View style={[styles.badge, { backgroundColor: syncMeta.bg }]}>
          <Text style={[styles.badgeText, { color: syncMeta.fg }]}>{syncMeta.label}</Text>
        </View>
      </View>

      <Text style={styles.title} numberOfLines={2}>
        {incident.title}
      </Text>
      <Text style={styles.siteText} numberOfLines={1}>
        Ubicación: {incident.siteName}
      </Text>

      <View style={styles.chipsRow}>
        <View style={[styles.chip, { backgroundColor: stStyle.bg }]}>
          <Text style={[styles.chipText, { color: stStyle.fg }]}>
            {statusLabels[incident.status]}
          </Text>
        </View>
        <View style={[styles.chip, { backgroundColor: sevStyle.bg }]}>
          <Text style={[styles.chipText, { color: sevStyle.fg }]}>
            Severidad {severityLabels[incident.severity]}
          </Text>
        </View>
        <View style={styles.categoryChip}>
          <Text style={styles.categoryChipText}>{categoryLabels[incident.category]}</Text>
        </View>
        {incident.verifiedBySupervisor && (
          <View style={[styles.chip, { backgroundColor: colors.purpleBg }]}>
            <Text style={[styles.chipText, { color: '#D8B4FE' }]}>
              {incident.auditCode ?? 'CERTIFICADA'}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.footerRow}>
        <Text style={styles.footerText}>Resp.: {incident.assignedToName}</Text>
        <Text style={styles.footerText}>{formatDateTime(incident.updatedAt)}</Text>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.bgCard,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  codeText: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  title: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  siteText: {
    color: colors.textSecondary,
    fontSize: 12.5,
    marginBottom: 10,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  chip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  categoryChip: {
    backgroundColor: colors.bgElevated,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  categoryChipText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopColor: colors.border,
    borderTopWidth: 1,
    paddingTop: 8,
  },
  footerText: {
    color: colors.textMuted,
    fontSize: 11,
  },
});
