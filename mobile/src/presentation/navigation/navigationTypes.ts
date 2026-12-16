export type MainTabParamList = {
  DashboardTab: undefined;
  IncidentsTab: { initialFilter?: 'all' | 'open' | 'in_progress' | 'resolved' | 'pending' } | undefined;
  SyncQueueTab: undefined;
  ProfileLogsTab: undefined;
};

export type RootStackParamList = {
  MainTabs: undefined;
  IncidentDetail: { incidentId: string };
  IncidentForm: { incidentId?: string } | undefined;
};
