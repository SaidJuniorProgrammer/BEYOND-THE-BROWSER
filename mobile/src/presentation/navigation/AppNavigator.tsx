import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../../application/AppProvider';
import { ConnectivityBanner } from '../components/ConnectivityBanner';
import { DashboardScreen } from '../screens/DashboardScreen';
import { IncidentDetailScreen } from '../screens/IncidentDetailScreen';
import { IncidentFormScreen } from '../screens/IncidentFormScreen';
import { IncidentListScreen } from '../screens/IncidentListScreen';
import { LoginScreen } from '../screens/LoginScreen';
import { ProfileLogsScreen } from '../screens/ProfileLogsScreen';
import { SyncQueueScreen } from '../screens/SyncQueueScreen';
import { colors } from '../theme/theme';
import { MainTabParamList, RootStackParamList } from './navigationTypes';

const Tab = createBottomTabNavigator<MainTabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.bgPrimary,
    card: colors.bgCard,
    text: colors.textPrimary,
    border: colors.border,
    primary: colors.accent,
  },
};

const TabIcon: React.FC<{ symbol: string; focused: boolean }> = ({ symbol, focused }) => (
  <Text
    style={{
      fontSize: 15,
      color: focused ? colors.accent : colors.textMuted,
      fontWeight: '800',
    }}
  >
    {symbol}
  </Text>
);

const MainTabsShell: React.FC = () => {
  const { syncQueue } = useApp();
  const pendingCount = syncQueue.length;

  return (
    <SafeAreaView style={styles.safeShell} edges={['top']}>
      <ConnectivityBanner />
      <Tab.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: colors.bgCard },
          headerTintColor: colors.textPrimary,
          headerTitleStyle: { fontWeight: '800', fontSize: 16 },
          tabBarStyle: {
            backgroundColor: colors.bgCard,
            borderTopColor: colors.border,
            height: 60,
            paddingBottom: 7,
            paddingTop: 5,
          },
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
        }}
      >
        <Tab.Screen
          name="DashboardTab"
          component={DashboardScreen}
          options={{
            title: 'Panel Operativo',
            tabBarLabel: 'Panel',
            tabBarIcon: ({ focused }) => <TabIcon symbol="▣" focused={focused} />,
          }}
        />
        <Tab.Screen
          name="IncidentsTab"
          component={IncidentListScreen}
          options={{
            title: 'Órdenes e Incidencias',
            tabBarLabel: 'Incidencias',
            tabBarIcon: ({ focused }) => <TabIcon symbol="☰" focused={focused} />,
          }}
        />
        <Tab.Screen
          name="SyncQueueTab"
          component={SyncQueueScreen}
          options={{
            title: 'Resiliencia y Sincronización',
            tabBarLabel: 'Cola Sync',
            tabBarBadge: pendingCount > 0 ? pendingCount : undefined,
            tabBarBadgeStyle: {
              backgroundColor: colors.warning,
              color: '#0B1220',
              fontWeight: '800',
              fontSize: 10,
            },
            tabBarIcon: ({ focused }) => <TabIcon symbol="⇅" focused={focused} />,
          }}
        />
        <Tab.Screen
          name="ProfileLogsTab"
          component={ProfileLogsScreen}
          options={{
            title: 'Sesión y Observabilidad',
            tabBarLabel: 'Perfil / Logs',
            tabBarIcon: ({ focused }) => <TabIcon symbol="⚙" focused={focused} />,
          }}
        />
      </Tab.Navigator>
    </SafeAreaView>
  );
};

export const AppNavigator: React.FC = () => {
  const { bootstrapping, session } = useApp();

  if (bootstrapping) {
    return (
      <View style={styles.bootContainer}>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={styles.bootText}>
          Inicializando motor local SQLite y sesión segura...
        </Text>
      </View>
    );
  }

  return (
    <NavigationContainer theme={navTheme}>
      {!session ? (
        <LoginScreen />
      ) : (
        <Stack.Navigator
          screenOptions={{
            headerStyle: { backgroundColor: colors.bgCard },
            headerTintColor: colors.textPrimary,
            headerTitleStyle: { fontWeight: '800', fontSize: 16 },
          }}
        >
          <Stack.Screen
            name="MainTabs"
            component={MainTabsShell}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="IncidentDetail"
            component={IncidentDetailScreen}
            options={{ title: 'Detalle de Incidencia' }}
          />
          <Stack.Screen
            name="IncidentForm"
            component={IncidentFormScreen}
            options={({ route }) => ({
              title: route.params?.incidentId ? 'Editar Incidencia' : 'Nueva Orden de Campo',
            })}
          />
        </Stack.Navigator>
      )}
    </NavigationContainer>
  );
};

const styles = StyleSheet.create({
  safeShell: {
    flex: 1,
    backgroundColor: colors.bgPrimary,
  },
  bootContainer: {
    flex: 1,
    backgroundColor: colors.bgPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  bootText: {
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: 12,
  },
});
