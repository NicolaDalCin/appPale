import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import {
  ArrowLeftRight,
  Camera,
  ChevronRight,
  PieChart,
  Play,
  ScanLine,
  Settings,
} from 'lucide-react-native';
import { getServices } from '../services';
import type {
  DailyNutritionSummary,
  NutritionGoals,
  WorkoutSession,
  WorkoutStats,
  WorkoutTemplate,
} from '../types/models';
import { toLocalDateString } from '../utils/exifDate';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { MacroRings } from '../components/charts/MacroRings';
import type { MainTabParamList, RootStackParamList } from '../navigation/types';

type RootNav = NativeStackNavigationProp<RootStackParamList>;
type TabNav = BottomTabNavigationProp<MainTabParamList>;

export function HomeScreen() {
  const rootNav = useNavigation<RootNav>();
  const tabNav = useNavigation<TabNav>();

  const [displayName, setDisplayName] = useState('Atleta');
  const [summary, setSummary] = useState<DailyNutritionSummary>({
    logDate: toLocalDateString(),
    calories: 0,
    proteinG: 0,
    carbsG: 0,
    fatG: 0,
    entries: [],
  });
  const [goals, setGoals] = useState<NutritionGoals>({
    calories: 2400,
    proteinG: 165,
    carbsG: 260,
    fatG: 75,
  });
  const [stats, setStats] = useState<WorkoutStats>({
    streakDays: 0,
    sessionsThisWeek: 0,
    totalSessions: 0,
    volumeThisWeekKg: 0,
    weeklySeries: [],
  });
  const [nextTemplate, setNextTemplate] = useState<WorkoutTemplate | null>(null);
  const [activeSession, setActiveSession] = useState<WorkoutSession | null>(null);

  const load = useCallback(async () => {
    const svc = getServices();
    const today = toLocalDateString();
    const [profile, nutSummary, nutGoals, wkStats, templates, active] = await Promise.all([
      svc.profile.getProfile(),
      svc.nutrition.getDailySummary(today),
      svc.nutrition.getGoals(),
      svc.workouts.getStats(),
      svc.workouts.listTemplates(),
      svc.workouts.getActiveSession(),
    ]);
    setDisplayName(profile.displayName);
    setSummary(nutSummary);
    setGoals(nutGoals);
    setStats(wkStats);
    setNextTemplate(templates[0] ?? null);
    setActiveSession(active);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load])
  );

  const handleStartWorkout = async () => {
    const svc = getServices();
    if (activeSession) {
      rootNav.navigate('ActiveWorkout', { sessionId: activeSession.id });
      return;
    }
    const created = await svc.workouts.startSession(nextTemplate);
    rootNav.navigate('ActiveWorkout', { sessionId: created.id });
  };

  const weekdayLabel = new Date().toLocaleDateString('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Header pulito e umano */}
        <View style={styles.header}>
          <View style={{ gap: 2 }}>
            <Text style={styles.dateSub}>{weekdayLabel}</Text>
            <Text style={styles.title}>Ciao, {displayName}</Text>
          </View>
          <Pressable
            onPress={() => rootNav.navigate('Settings')}
            style={styles.settingsBtn}
            accessibilityLabel="Impostazioni"
          >
            <Settings size={20} color={colors.textSecondary} />
          </Pressable>
        </View>

        {/* Striscia riepilogo essenziale senza 3 box separati */}
        <View style={styles.statsStrip}>
          <View style={styles.statCell}>
            <Text style={styles.statNum}>{stats.streakDays}</Text>
            <Text style={styles.statLbl}>giorni streak</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCell}>
            <Text style={styles.statNum}>{stats.sessionsThisWeek}</Text>
            <Text style={styles.statLbl}>allenamenti 7g</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCell}>
            <Text style={styles.statNum}>
              {stats.volumeThisWeekKg >= 1000
                ? `${(stats.volumeThisWeekKg / 1000).toFixed(1)}t`
                : `${stats.volumeThisWeekKg}kg`}
            </Text>
            <Text style={styles.statLbl}>volume 7g</Text>
          </View>
        </View>

        {/* Prossimo allenamento */}
        <SurfaceCard accented={Boolean(activeSession)} style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.cardKicker}>
                {activeSession ? 'Sessione in corso' : 'Prossimo allenamento'}
              </Text>
              <Text style={styles.cardTitle}>
                {activeSession ? activeSession.name : nextTemplate?.name ?? 'Allenamento libero'}
              </Text>
            </View>
            <Pressable onPress={() => tabNav.navigate('WorkoutTab')} hitSlop={8}>
              <Text style={styles.linkText}>Schede</Text>
            </Pressable>
          </View>
          <Text style={styles.cardSub}>
            {activeSession
              ? `${activeSession.sets.filter((s) => s.completed).length} di ${activeSession.sets.length} serie completate`
              : nextTemplate
                ? `${nextTemplate.exercises.length} esercizi · circa ${nextTemplate.estimatedMinutes} min`
                : 'Inizia senza scheda o creane una.'}
          </Text>
          <TactileButton
            label={activeSession ? 'Riprendi allenamento' : 'Inizia ora'}
            onPress={handleStartWorkout}
            icon={<Play size={16} color={colors.onAccent} fill={colors.onAccent} />}
          />
        </SurfaceCard>

        {/* Riepilogo calorie e macro */}
        <SurfaceCard style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Oggi a tavola</Text>
            <Pressable onPress={() => tabNav.navigate('NutritionTab')} hitSlop={8}>
              <Text style={styles.linkText}>Diario</Text>
            </Pressable>
          </View>
          <MacroRings
            calories={summary.calories}
            goalCalories={goals.calories}
            proteinG={summary.proteinG}
            goalProteinG={goals.proteinG}
            carbsG={summary.carbsG}
            goalCarbsG={goals.carbsG}
            fatG={summary.fatG}
            goalFatG={goals.fatG}
          />
          <View style={styles.macroFooter}>
            <Text style={styles.macroText}>
              <Text style={styles.macroBold}>{summary.calories}</Text> / {goals.calories} kcal
            </Text>
            <Pressable
              onPress={() => rootNav.navigate('FoodScanner', { logDate: toLocalDateString() })}
              style={styles.scanLink}
            >
              <Camera size={14} color={colors.accent} />
              <Text style={styles.scanLinkText}>Foto piatto</Text>
            </Pressable>
          </View>
        </SurfaceCard>

        {/* Accesso diretto al Recap Distretti */}
        <Pressable onPress={() => rootNav.navigate('MuscleRecap')}>
          <SurfaceCard style={styles.recapRow}>
            <View style={styles.recapIcon}>
              <PieChart size={20} color={colors.accent} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.recapTitle}>Recap distretti muscolari</Text>
              <Text style={styles.recapSub}>
                Grafico a torta serie (0.3x secondari) e trend 1RM
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </SurfaceCard>
        </Pressable>

        {/* Azioni rapide pulite (riga compatta, non 2x2 AI tiles) */}
        <View style={styles.quickList}>
          <Pressable
            onPress={() => rootNav.navigate('LoadConverter')}
            style={styles.quickRow}
          >
            <ArrowLeftRight size={18} color={colors.secondary} />
            <Text style={styles.quickLabel}>Converti carico tra macchinari</Text>
            <ChevronRight size={16} color={colors.textMuted} />
          </Pressable>
          <View style={styles.quickSep} />
          <Pressable
            onPress={() => rootNav.navigate('MachineScanner')}
            style={styles.quickRow}
          >
            <ScanLine size={18} color={colors.accent} />
            <Text style={styles.quickLabel}>Analizza leva di un macchinario</Text>
            <ChevronRight size={16} color={colors.textMuted} />
          </Pressable>
          <View style={styles.quickSep} />
          <Pressable
            onPress={() => rootNav.navigate('ProgressPhotoCapture')}
            style={styles.quickRow}
          >
            <Camera size={18} color={colors.warning} />
            <Text style={styles.quickLabel}>Nuova foto progresso</Text>
            <ChevronRight size={16} color={colors.textMuted} />
          </Pressable>
        </View>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.xs,
  },
  dateSub: {
    fontSize: 13,
    color: colors.textMuted,
    textTransform: 'capitalize',
  },
  title: {
    ...typography.display,
  },
  settingsBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    backgroundColor: colors.surface1,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface1,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md + 2,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
    backgroundColor: colors.borderStrong,
  },
  statNum: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  statLbl: {
    fontSize: 11,
    color: colors.textMuted,
  },
  card: {
    gap: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardKicker: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.accent,
  },
  cardTitle: {
    ...typography.title,
    fontSize: 19,
  },
  cardSub: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.accent,
  },
  macroFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  macroText: {
    fontSize: 13,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  macroBold: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  scanLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    minHeight: 34,
    borderRadius: radii.pill,
    backgroundColor: colors.accentMuted,
  },
  scanLinkText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.accent,
  },
  recapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  recapIcon: {
    width: 42,
    height: 42,
    borderRadius: radii.inner,
    backgroundColor: colors.accentMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recapTitle: {
    ...typography.bodyMedium,
  },
  recapSub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  quickList: {
    backgroundColor: colors.surface1,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
  },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 54,
  },
  quickLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: colors.textPrimary,
  },
  quickSep: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
});
