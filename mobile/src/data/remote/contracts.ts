export type UserRole = 'technician' | 'supervisor';

export type IncidentCategory = 'electrical' | 'network' | 'hydraulic' | 'structural';
export type IncidentSeverity = 'low' | 'medium' | 'high' | 'critical';
export type IncidentStatus = 'open' | 'in_progress' | 'resolved';
export type IncidentLogAction =
  | 'created'
  | 'status_change'
  | 'note_added'
  | 'updated'
  | 'verified'
  | 'conflict_merged';

export type SyncRecordStatus = 'synced' | 'pending_create' | 'pending_update';

export type ConnectivityMode = 'ONLINE' | 'BACKEND_UNAVAILABLE' | 'OFFLINE' | 'CHECKING';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  unit: string;
}

export interface AuthSession {
  token: string;
  expiresAt: string;
  user: UserProfile;
  apiBaseUrl: string;
}

export interface IncidentDto {
  id: string;
  code: string;
  title: string;
  description: string;
  siteName: string;
  category: IncidentCategory;
  severity: IncidentSeverity;
  status: IncidentStatus;
  fieldNotes: string;
  assignedToName: string;
  verifiedBySupervisor: boolean;
  verifiedAt: string | null;
  auditCode: string | null;
  version: number;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface LocalIncident extends IncidentDto {
  syncStatus: SyncRecordStatus;
}

export interface IncidentLogDto {
  id: string;
  incidentId: string;
  authorName: string;
  actionType: IncidentLogAction;
  message: string;
  createdAt: string;
}

export interface LocalIncidentLog extends IncidentLogDto {
  syncStatus: 'synced' | 'pending';
}

export type SyncOperationType = 'CREATE_INCIDENT' | 'UPDATE_INCIDENT' | 'ADD_LOG';

export interface SyncQueueItem {
  id: string;
  idempotencyKey: string;
  entityId: string;
  operationType: SyncOperationType;
  payloadJson: string;
  status: 'pending' | 'syncing' | 'failed';
  attempts: number;
  lastError: string | null;
  createdAt: string;
}

export interface ObservabilityLogEntry {
  id: number;
  level: 'INFO' | 'WARN' | 'ERROR';
  category: 'AUTH' | 'SYNC' | 'LOCAL_DB' | 'NETWORK';
  message: string;
  createdAt: string;
}

export interface LoginResponseDto {
  token: string;
  expiresAt: string;
  user: UserProfile;
  serverTimestamp: string;
}

export interface IncidentsSnapshotDto {
  items: IncidentDto[];
  logs: IncidentLogDto[];
  serverTimestamp: string;
}

export interface IncidentMutationResponseDto {
  incident: IncidentDto;
  logs: IncidentLogDto[];
  conflictResolved?: boolean;
  auditCode?: string;
  serverTimestamp: string;
}

export interface CreateIncidentInput {
  title: string;
  description: string;
  siteName: string;
  category: IncidentCategory;
  severity: IncidentSeverity;
  status: IncidentStatus;
  fieldNotes: string;
}

export interface UpdateIncidentInput {
  title?: string;
  description?: string;
  siteName?: string;
  category?: IncidentCategory;
  severity?: IncidentSeverity;
  status?: IncidentStatus;
  fieldNotes?: string;
}
