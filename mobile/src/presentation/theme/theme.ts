import {
  IncidentCategory,
  IncidentSeverity,
  IncidentStatus,
  SyncRecordStatus,
} from '../../data/remote/contracts';

export const colors = {
  bgPrimary: '#0B1220',
  bgCard: '#131C2E',
  bgElevated: '#1B2740',
  bgInput: '#0F172A',
  border: '#263554',
  textPrimary: '#F1F5F9',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  accent: '#38BDF8',
  accentDark: '#0284C7',
  success: '#10B981',
  successBg: '#064E3B',
  warning: '#F59E0B',
  warningBg: '#451A03',
  danger: '#EF4444',
  dangerBg: '#450A0A',
  purple: '#A855F7',
  purpleBg: '#3B0764',
};

export const categoryLabels: Record<IncidentCategory, string> = {
  electrical: 'Eléctrica',
  network: 'Telecom / Red',
  hydraulic: 'Hidráulica',
  structural: 'Estructural',
};

export const severityLabels: Record<IncidentSeverity, string> = {
  low: 'Baja',
  medium: 'Media',
  high: 'Alta',
  critical: 'Crítica',
};

export const severityColors: Record<IncidentSeverity, { fg: string; bg: string }> = {
  low: { fg: '#38BDF8', bg: '#0C4A6E' },
  medium: { fg: '#FBBF24', bg: '#451A03' },
  high: { fg: '#FB923C', bg: '#431407' },
  critical: { fg: '#F87171', bg: '#450A0A' },
};

export const statusLabels: Record<IncidentStatus, string> = {
  open: 'Abierta',
  in_progress: 'En Progreso',
  resolved: 'Resuelta',
};

export const statusColors: Record<IncidentStatus, { fg: string; bg: string }> = {
  open: { fg: '#F87171', bg: '#450A0A' },
  in_progress: { fg: '#38BDF8', bg: '#0C4A6E' },
  resolved: { fg: '#34D399', bg: '#064E3B' },
};

export function getSyncBadgeMeta(syncStatus: SyncRecordStatus, version: number): {
  label: string;
  fg: string;
  bg: string;
} {
  if (syncStatus === 'synced') {
    return {
      label: `CONFIRMADO v${version}`,
      fg: '#34D399',
      bg: '#064E3B',
    };
  }
  if (syncStatus === 'pending_create') {
    return {
      label: 'LOCAL · PENDIENTE CREAR',
      fg: '#FBBF24',
      bg: '#451A03',
    };
  }
  return {
    label: 'LOCAL · PENDIENTE SYNC',
    fg: '#FBBF24',
    bg: '#451A03',
  };
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Sin sincronización registrada aún';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}
