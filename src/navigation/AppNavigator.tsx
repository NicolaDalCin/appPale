import React from 'react';
import { Platform } from 'react-native';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  Dumbbell,
  Home,
  User,
  Users,
  Utensils,
} from 'lucide-react-native';
import { colors } from '../theme/tokens';
import { HomeScreen } from '../screens/HomeScreen';
import { WorkoutScreen } from '../screens/WorkoutScreen';
import { ActiveWorkoutScreen } from '../screens/ActiveWorkoutScreen';
import { TemplateEditorScreen } from '../screens/TemplateEditorScreen';
import { WorkoutDetailScreen } from '../screens/WorkoutDetailScreen';
import { ExercisesScreen } from '../screens/ExercisesScreen';
import { ExerciseDetailScreen } from '../screens/ExerciseDetailScreen';
import { BiomechanicsLabScreen } from '../screens/BiomechanicsLabScreen';
import { MachineScannerScreen } from '../screens/MachineScannerScreen';
import { LoadConverterScreen } from '../screens/LoadConverterScreen';
import { NutritionScreen } from '../screens/NutritionScreen';
import { FoodScannerScreen } from '../screens/FoodScannerScreen';
import { ProgressSocialScreen } from '../screens/ProgressSocialScreen';
import { ProgressPhotoCaptureScreen } from '../screens/ProgressPhotoCaptureScreen';
import { PhotoCompareScreen } from '../screens/PhotoCompareScreen';
import { PhotoDetailScreen } from '../screens/PhotoDetailScreen';
import { MuscleRecapScreen } from '../screens/MuscleRecapScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import type { MainTabParamList, RootStackParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

const IronTrackTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.bg,
    card: colors.surface1,
    text: colors.textPrimary,
    border: colors.border,
    primary: colors.accent,
    notification: colors.accent,
  },
};

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.surface1,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: Platform.OS === 'android' ? 68 : 84,
          paddingTop: 8,
          paddingBottom: Platform.OS === 'android' ? 10 : 24,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tab.Screen
        name="HomeTab"
        component={HomeScreen}
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => <Home size={size - 2} color={color} />,
        }}
      />
      <Tab.Screen
        name="WorkoutTab"
        component={WorkoutScreen}
        options={{
          title: 'Allenamento',
          tabBarIcon: ({ color, size }) => <Dumbbell size={size - 2} color={color} />,
        }}
      />
      <Tab.Screen
        name="NutritionTab"
        component={NutritionScreen}
        options={{
          title: 'Nutrizione',
          tabBarIcon: ({ color, size }) => <Utensils size={size - 2} color={color} />,
        }}
      />
      <Tab.Screen
        name="ProgressSocialTab"
        component={ProgressSocialScreen}
        options={{
          title: 'Social',
          tabBarIcon: ({ color, size }) => <Users size={size - 2} color={color} />,
        }}
      />
      <Tab.Screen
        name="ProfileTab"
        component={ProfileScreen}
        options={{
          title: 'Profilo',
          tabBarIcon: ({ color, size }) => <User size={size - 2} color={color} />,
        }}
      />
    </Tab.Navigator>
  );
}

export function AppNavigator() {
  return (
    <NavigationContainer theme={IronTrackTheme}>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface1 },
          headerTintColor: colors.textPrimary,
          headerTitleStyle: { fontWeight: '700', fontSize: 17 },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="MainTabs" component={MainTabs} options={{ headerShown: false }} />
        <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Impostazioni' }} />
        <Stack.Screen
          name="ActiveWorkout"
          component={ActiveWorkoutScreen}
          options={{ title: 'Sessione Attiva' }}
        />
        <Stack.Screen
          name="TemplateEditor"
          component={TemplateEditorScreen}
          options={{ title: 'Editor Scheda' }}
        />
        <Stack.Screen
          name="ExerciseDetail"
          component={ExerciseDetailScreen}
          options={{ title: 'Scheda Esercizio' }}
        />
        <Stack.Screen
          name="BiomechanicsLab"
          component={BiomechanicsLabScreen}
          options={{ title: 'Laboratorio Biomeccanico' }}
        />
        <Stack.Screen
          name="MachineScanner"
          component={MachineScannerScreen}
          options={{ title: 'Scanner Macchinario AI' }}
        />
        <Stack.Screen
          name="LoadConverter"
          component={LoadConverterScreen}
          options={{ title: 'Convertitore di Carico' }}
        />
        <Stack.Screen
          name="FoodScanner"
          component={FoodScannerScreen}
          options={{ title: 'Scanner Piatto AI' }}
        />
        <Stack.Screen
          name="ProgressPhotoCapture"
          component={ProgressPhotoCaptureScreen}
          options={{ title: 'Scatto con Overlay' }}
        />
        <Stack.Screen
          name="PhotoCompare"
          component={PhotoCompareScreen}
          options={{ title: 'Confronto Prima / Dopo' }}
        />
        <Stack.Screen
          name="PhotoDetail"
          component={PhotoDetailScreen}
          options={{ title: 'Dettaglio Foto Progresso' }}
        />
        <Stack.Screen
          name="MuscleRecap"
          component={MuscleRecapScreen}
          options={{ title: 'Distribuzione muscoli' }}
        />
        <Stack.Screen
          name="ExercisesLibrary"
          component={ExercisesScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="WorkoutDetail"
          component={WorkoutDetailScreen}
          options={{ title: 'Dettaglio allenamento' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
