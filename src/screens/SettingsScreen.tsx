import React, { useEffect, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CloudOff, Database, KeyRound, ShieldCheck, Trash2 } from 'lucide-react-native';
import { getServices } from '../services';
import {
  clearAllAIKeys,
  loadAISettings,
  saveAISettings,
} from '../services/ai/visionService';
import type { AIProvider } from '../types/models';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { ChipFilter } from '../components/ui/ChipFilter';
import { MonoLabel } from '../components/ui/MonoLabel';

export function SettingsScreen() {
  const [provider, setProvider] = useState<AIProvider>('gemini');
  const [geminiKey, setGeminiKey] = useState('');
  const [openaiKey, setOpenaiKey] = useState('');
  const [displayName, setDisplayName] = useState('Atleta');
  const [username, setUsername] = useState('atleta_iron');
  const [goalCal, setGoalCal] = useState('2400');
  const [goalP, setGoalP] = useState('165');
  const [goalC, setGoalC] = useState('260');
  const [goalF, setGoalF] = useState('75');
  const [exerciseCount, setExerciseCount] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const svc = getServices();
      const [ai, profile, cnt] = await Promise.all([
        loadAISettings(),
        svc.profile.getProfile(),
        svc.exercises.count(),
      ]);
      setProvider(ai.provider);
      setGeminiKey(ai.geminiKey);
      setOpenaiKey(ai.openaiKey);
      setDisplayName(profile.displayName);
      setUsername(profile.username);
      setGoalCal(String(profile.goals.calories));
      setGoalP(String(profile.goals.proteinG));
      setGoalC(String(profile.goals.carbsG));
      setGoalF(String(profile.goals.fatG));
      setExerciseCount(cnt);
    })().catch(() => {});
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const svc = getServices();
      await Promise.all([
        saveAISettings({ provider, geminiKey, openaiKey }),
        svc.profile.updateProfile({ displayName, username }),
        svc.nutrition.updateGoals({
          calories: Math.max(800, Number(goalCal) || 2400),
          proteinG: Math.max(30, Number(goalP) || 165),
          carbsG: Math.max(30, Number(goalC) || 260),
          fatG: Math.max(20, Number(goalF) || 75),
        }),
      ]);
      Alert.alert('Salvato', 'Impostazioni locali e API Key (SecureStore) aggiornate.');
    } catch (e) {
      Alert.alert('Errore', e instanceof Error ? e.message : 'Impossibile salvare le impostazioni.');
    } finally {
      setSaving(false);
    }
  };

  const handleClearKeys = () => {
    Alert.alert('Rimuovi API Key', 'Vuoi cancellare le chiavi Gemini e OpenAI salvate nel SecureStore?', [
      { text: 'Annulla', style: 'cancel' },
      {
        text: 'Rimuovi',
        style: 'destructive',
        onPress: async () => {
          await clearAllAIKeys();
          setGeminiKey('');
          setOpenaiKey('');
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* AI Vision */}
        <SurfaceCard style={styles.card}>
          <View style={styles.cardTitleRow}>
            <KeyRound size={18} color={colors.accent} />
            <Text style={styles.cardTitle}>AI Vision Scanner (SecureStore)</Text>
          </View>
          <Text style={styles.helper}>
            Le chiavi restano cifrate solo sul dispositivo tramite expo-secure-store e chiamano direttamente Gemini o OpenAI.
          </Text>

          <View style={styles.chipRow}>
            <ChipFilter
              label="Gemini 2.5 Flash"
              active={provider === 'gemini'}
              onPress={() => setProvider('gemini')}
            />
            <ChipFilter
              label="OpenAI GPT-4o mini"
              active={provider === 'openai'}
              onPress={() => setProvider('openai')}
              tone="secondary"
            />
          </View>

          <View style={styles.field}>
            <MonoLabel>GEMINI API KEY</MonoLabel>
            <TextInput
              style={styles.input}
              value={geminiKey}
              onChangeText={setGeminiKey}
              placeholder="AIza..."
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          <View style={styles.field}>
            <MonoLabel>OPENAI API KEY (OPZIONALE)</MonoLabel>
            <TextInput
              style={styles.input}
              value={openaiKey}
              onChangeText={setOpenaiKey}
              placeholder="sk-..."
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          <TactileButton
            label="Rimuovi chiavi salvate"
            onPress={handleClearKeys}
            variant="danger"
            compact
            icon={<Trash2 size={15} color={colors.danger} />}
          />
        </SurfaceCard>

        {/* Profilo & Obiettivi */}
        <SurfaceCard style={styles.card}>
          <View style={styles.cardTitleRow}>
            <ShieldCheck size={18} color={colors.secondary} />
            <Text style={styles.cardTitle}>Profilo & Obiettivi Giornalieri</Text>
          </View>

          <View style={styles.twoCol}>
            <View style={[styles.field, styles.flex1]}>
              <MonoLabel>NOME</MonoLabel>
              <TextInput
                style={styles.input}
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="Nome"
                placeholderTextColor={colors.textMuted}
              />
            </View>
            <View style={[styles.field, styles.flex1]}>
              <MonoLabel>USERNAME</MonoLabel>
              <TextInput
                style={styles.input}
                value={username}
                onChangeText={setUsername}
                placeholder="atleta_iron"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
              />
            </View>
          </View>

          <View style={styles.twoCol}>
            <View style={[styles.field, styles.flex1]}>
              <MonoLabel>CALORIE (KCAL)</MonoLabel>
              <TextInput
                style={[styles.input, typography.tabular]}
                value={goalCal}
                onChangeText={setGoalCal}
                keyboardType="numeric"
              />
            </View>
            <View style={[styles.field, styles.flex1]}>
              <MonoLabel>PROTEINE (G)</MonoLabel>
              <TextInput
                style={[styles.input, typography.tabular]}
                value={goalP}
                onChangeText={setGoalP}
                keyboardType="numeric"
              />
            </View>
          </View>

          <View style={styles.twoCol}>
            <View style={[styles.field, styles.flex1]}>
              <MonoLabel>CARBOIDRATI (G)</MonoLabel>
              <TextInput
                style={[styles.input, typography.tabular]}
                value={goalC}
                onChangeText={setGoalC}
                keyboardType="numeric"
              />
            </View>
            <View style={[styles.field, styles.flex1]}>
              <MonoLabel>GRASSI (G)</MonoLabel>
              <TextInput
                style={[styles.input, typography.tabular]}
                value={goalF}
                onChangeText={setGoalF}
                keyboardType="numeric"
              />
            </View>
          </View>
        </SurfaceCard>

        {/* Stato Storage & Predisposizione Firebase */}
        <SurfaceCard style={styles.card}>
          <View style={styles.cardTitleRow}>
            <Database size={18} color={colors.textSecondary} />
            <Text style={styles.cardTitle}>Architettura Local-First</Text>
          </View>
          <View style={styles.infoRow}>
            <CloudOff size={16} color={colors.accent} />
            <Text style={styles.infoText}>
              Modalità 100% offline attiva. Nessun dato lascia il telefono tranne le foto inviate manualmente allo scanner AI.
            </Text>
          </View>
          <Text style={styles.metaText}>
            Database esercizi offline: {exerciseCount} voci (free-exercise-db).
          </Text>
          <Text style={styles.metaText}>
            Layer predisposti: services/storage, services/sync, services/social (pronti per Firebase Auth, Firestore e Storage).
          </Text>
        </SurfaceCard>

        <TactileButton label="Salva Impostazioni" onPress={handleSave} loading={saving} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  card: {
    gap: spacing.md,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardTitle: {
    ...typography.section,
  },
  helper: {
    ...typography.caption,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  field: {
    gap: spacing.xs,
  },
  input: {
    backgroundColor: colors.surface2,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    color: colors.textPrimary,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    fontSize: 15,
  },
  twoCol: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  flex1: {
    flex: 1,
  },
  infoRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  infoText: {
    ...typography.caption,
    flex: 1,
  },
  metaText: {
    fontSize: 12,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
});
