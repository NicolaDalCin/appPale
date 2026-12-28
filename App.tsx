import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { initServices } from './src/services';
import { AppNavigator } from './src/navigation/AppNavigator';
import { ToastProvider } from './src/components/ui/Toast';
import { ConfirmProvider } from './src/components/ui/ConfirmDialog';
import { colors, spacing, typography } from './src/theme/tokens';

export default function App() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    initServices()
      .then(() => setReady(true))
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Errore inizializzazione database locale.');
      });
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StatusBar style="light" backgroundColor={colors.bg} />
        {ready ? (
          <ToastProvider>
            <ConfirmProvider>
              <AppNavigator />
            </ConfirmProvider>
          </ToastProvider>
        ) : (
          <View style={styles.splash}>
            <Text style={styles.brand}>IRONTRACK</Text>
            {error ? (
              <Text style={styles.errText}>{error}</Text>
            ) : (
              <>
                <ActivityIndicator size="large" color={colors.accent} />
                <Text style={styles.sub}>Preparazione database offline SQLite...</Text>
              </>
            )}
          </View>
        )}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  splash: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.xl,
  },
  brand: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: 3,
    color: colors.accent,
  },
  sub: {
    ...typography.caption,
    textAlign: 'center',
  },
  errText: {
    fontSize: 13,
    color: colors.danger,
    textAlign: 'center',
  },
});
