import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { CompositeScreenProps } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useApp } from '../../application/AppProvider';
import { IncidentCard } from '../components/IncidentCard';
import { MainTabParamList, RootStackParamList } from '../navigation/navigationTypes';
import { colors } from '../theme/theme';

type FilterMode = 'all' | 'open' | 'in_progress' | 'resolved' | 'pending';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'IncidentsTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

const FILTERS: Array<{ key: FilterMode; label: string }> = [
  { key: 'all', label: 'Todas' },
  { key: 'open', label: 'Abiertas' },
  { key: 'in_progress', label: 'En Progreso' },
  { key: 'resolved', label: 'Resueltas' },
  { key: 'pending', label: 'Pendientes Sync' },
];

export const IncidentListScreen: React.FC<Props> = ({ navigation, route }) => {
  const { incidents, isSyncing, syncNow } = useApp();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterMode>(route.params?.initialFilter ?? 'all');

  useEffect(() => {
    if (route.params?.initialFilter) {
      setFilter(route.params.initialFilter);
    }
  }, [route.params?.initialFilter]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return incidents.filter((item) => {
      if (filter === 'open' && item.status !== 'open') return false;
      if (filter === 'in_progress' && item.status !== 'in_progress') return false;
      if (filter === 'resolved' && item.status !== 'resolved') return false;
      if (filter === 'pending' && item.syncStatus === 'synced') return false;

      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.siteName.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [filter, incidents, query]);

  return (
    <View style={styles.container}>
      <View style={styles.topControls}>
        <View style={styles.searchRow}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar offline por código, título o estación..."
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
          />
          <Pressable
            onPress={() => navigation.navigate('IncidentForm')}
            style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.addBtnText}>+ Nueva</Text>
          </Pressable>
        </View>

        <View style={styles.filterRow}>
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => setFilter(f.key)}
                style={[styles.filterPill, active && styles.filterPillActive]}
              >
                <Text
                  style={[styles.filterPillText, active && styles.filterPillTextActive]}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={isSyncing}
            onRefresh={() => void syncNow()}
            tintColor={colors.accent}
          />
        }
        renderItem={({ item }) => (
          <IncidentCard
            incident={item}
            onPress={() => navigation.navigate('IncidentDetail', { incidentId: item.id })}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>Sin resultados locales</Text>
            <Text style={styles.emptySubtitle}>
              No se encontraron incidencias en SQLite que coincidan con el filtro seleccionado.
            </Text>
          </View>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgPrimary,
  },
  topControls: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    backgroundColor: colors.bgPrimary,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    backgroundColor: colors.bgCard,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
    color: colors.textPrimary,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  addBtn: {
    backgroundColor: colors.accent,
    borderRadius: 10,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  addBtnText: {
    color: '#0B1220',
    fontSize: 13,
    fontWeight: '800',
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  filterPill: {
    backgroundColor: colors.bgCard,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  filterPillActive: {
    backgroundColor: colors.accentDark,
    borderColor: colors.accent,
  },
  filterPillText: {
    color: colors.textSecondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  filterPillTextActive: {
    color: '#F8FAFC',
    fontWeight: '800',
  },
  listContent: {
    padding: 16,
    paddingBottom: 32,
  },
  emptyBox: {
    backgroundColor: colors.bgCard,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
    marginTop: 20,
  },
  emptyTitle: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 6,
  },
  emptySubtitle: {
    color: colors.textSecondary,
    fontSize: 12.5,
    textAlign: 'center',
  },
});
