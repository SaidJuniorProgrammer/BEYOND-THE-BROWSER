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

export interface UserPublic {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  unit: string;
}

export interface Incident {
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

export interface IncidentLog {
  id: string;
  incidentId: string;
  authorName: string;
  actionType: IncidentLogAction;
  message: string;
  createdAt: string;
}

export interface AuthTokenPayload {
  sub: string;
  email: string;
  fullName: string;
  role: UserRole;
  unit: string;
  jti: string;
  iat?: number;
  exp?: number;
}
