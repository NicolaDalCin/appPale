import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import {
  ArrowLeftRight,
  Camera,
  Dumbbell,
  Flame,
  Play,
  ScanLine,
  Settings,
  WifiOff,
  Zap,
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
import { MonoLabel } from '../components/ui/MonoLabel';
import { SectionHeader } from '../components/ui/SectionHeader';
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
  const [exerciseCount, setExerciseCount] = useState(0);

  const load = useCallback(async () => {
    const svc = getServices();
    const today = toLocalDateString();
    const [profile, nutSummary, nutGoals, wkStats, templates, active, exCnt] = await Promise.all([
      svc.profile.getProfile(),
      svc.nutrition.getDailySummary(today),
      svc.nutrition.getGoals(),
      svc.workouts.getStats(),
      svc.workouts.listTemplates(),
      svc.workouts.getActiveSession(),
      svc.exercises.count(),
    ]);
    setDisplayName(profile.displayName);
    setSummary(nutSummary);
    setGoals(nutGoals);
    setStats(wkStats);
    setNextTemplate(templates[0] ?? null);
    setActiveSession(active);
    setExerciseCount(exCnt);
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

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.statusRow}>
              <View style={styles.statusDot} />
              <MonoLabel color={colors.accent}>IRONTRACK · LOCAL-FIRST</MonoLabel>
            </View>
            <Text style={styles.title}>Ciao, {displayName}</Text>
          </View>
          <Pressable
            onPress={() => rootNav.navigate('Settings')}
            style={styles.iconBtn}
            accessibilityLabel="Impostazioni"
          >
            <Settings size={20} color={colors.textPrimary} />
          </Pressable>
        </View>

        {/* Banner stato offline discreto */}
        <View style={styles.offlineChip}>
          <WifiOff size={13} color={colors.textSecondary} />
          <Text style={styles.offlineText}>
            100% offline su dispositivo ({exerciseCount} esercizi SQLite) · Pronto per Firebase
          </Text>
        </View>

        {/* Card Metriche Rapide */}
        <View style={styles.kpiRow}>
          <SurfaceCard style={styles.kpiCard}>
            <View style={styles.kpiTop}>
              <Flame size={15} color={colors.accent} />
              <MonoLabel>STREAK</MonoLabel>
            </View>
            <Text style={styles.kpiValue}>
              {stats.streakDays}
              <Text style={styles.kpiUnit}> gg</Text>
            </Text>
          </SurfaceCard>
          <SurfaceCard style={styles.kpiCard}>
            <View style={styles.kpiTop}>
              <Dumbbell size={15} color={colors.secondary} />
              <MonoLabel>7 GIORNI</MonoLabel>
            </View>
            <Text style={styles.kpiValue}>
              {stats.sessionsThisWeek}
              <Text style={styles.kpiUnit}> sed.</Text>
            </Text>
          </SurfaceCard>
          <SurfaceCard style={styles.kpiCard}>
            <View style={styles.kpiTop}>
              <Zap size={15} color={colors.warning} />
              <MonoLabel>VOL. SETT.</MonoLabel>
            </View>
            <Text style={styles.kpiValue}>
              {stats.volumeThisWeekKg >= 1000
                ? `${(stats.volumeThisWeekKg / 1000).toFixed(1)}t`
                : `${stats.volumeThisWeekKg}`}
            </Text>
          </SurfaceCard>
        </View>

        {/* Card Riepilogo Calorie & Macro */}
        <SurfaceCard style={styles.cardGap}>
          <SectionHeader
            code="01 · OGGI"
            title="Calorie e Macro"
            actionLabel="Apri diario"
            onAction={() => tabNav.navigate('NutritionTab')}
          />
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
            <Text style={styles.macroFootText}>
              Assunte: <Text style={styles.numBold}>{summary.calories}</Text> / {goals.calories} kcal
            </Text>
            <Pressable
              onPress={() => rootNav.navigate('FoodScanner', { logDate: toLocalDateString() })}
              style={styles.inlineAction}
            >
              <Camera size={14} color={colors.accent} />
              <Text style={styles.inlineActionText}>Scansiona piatto</Text>
            </Pressable>
          </View>
        </SurfaceCard>

        {/* Card Allenamento Pianificato */}
        <SurfaceCard accented={Boolean(activeSession)} style={styles.cardGap}>
          <SectionHeader
            code={activeSession ? 'LIVE · IN CORSO' : '02 · WORKOUT'}
            title={activeSession ? activeSession.name : nextTemplate?.name ?? 'Allenamento Libero'}
            actionLabel="Tutte le schede"
            onAction={() => tabNav.navigate('WorkoutTab')}
          />
          <Text style={styles.cardDesc}>
            {activeSession
              ? `${activeSession.sets.filter((s) => s.completed).length} / ${activeSession.sets.length} serie completate. Riprendi subito la sessione.`
              : nextTemplate
                ? `${nextTemplate.exercises.length} esercizi · ~${nextTemplate.estimatedMinutes} min · Suggerimento carico precedente attivo.`
                : 'Avvia una sessione libera oppure crea una scheda personalizzata.'}
          </Text>
          <TactileButton
            label={activeSession ? 'Riprendi Sessione Attiva' : 'Avvia Allenamento'}
            onPress={handleStartWorkout}
            icon={<Play size={18} color={colors.onAccent} fill={colors.onAccent} />}
          />
        </SurfaceCard>

        {/* Strumenti Rapidi Biomeccanica & Foto */}
        <View style={styles.quickSection}>
          <SectionHeader code="03 · STRUMENTI RAPIDI" title="Biomeccanica e Progressi" />
          <View style={styles.quickGrid}>
            <Pressable
              onPress={() => rootNav.navigate('MachineScanner')}
              style={styles.quickTile}
            >
              <View style={[styles.quickIcon, { backgroundColor: colors.accentMuted }]}>
                <ScanLine size={20} color={colors.accent} />
              </View>
              <Text style={styles.quickTitle}>Scanner Leve AI</Text>
              <Text style={styles.quickSub}>Stima curva per 10 kg</Text>
            </Pressable>
            <Pressable
              onPress={() => rootNav.navigate('LoadConverter')}
              style={styles.quickTile}
            >
              <View style={[styles.quickIcon, { backgroundColor: colors.secondaryMuted }]}>
                <ArrowLeftRight size={20} color={colors.secondary} />
              </View>
              <Text style={styles.quickTitle}>Converti Carico</Text>
              <Text style={styles.quickSub}>Sostituto equivalente</Text>
            </Pressable>
            <Pressable
              onPress={() => rootNav.navigate('ProgressPhotoCapture')}
              style={styles.quickTile}
            >
              <View style={[styles.quickIcon, { backgroundColor: colors.warningMuted }]}>
                <Camera size={20} color={colors.warning} />
              </View>
              <Text style={styles.quickTitle}>Foto Progresso</Text>
              <Text style={styles.quickSub}>Overlay posa fantasma</Text>
            </Pressable>
            <Pressable
              onPress={() => rootNav.navigate('BiomechanicsLab')}
              style={styles.quickTile}
            >
              <View style={[styles.quickIcon, { backgroundColor: colors.surface3 }]}>
                <Zap size={20} color={colors.textPrimary} />
              </View>
              <Text style={styles.quickTitle}>Lab Biomeccanico</Text>
              <Text style={styles.quickSub}>Watt, Joule e angoli</Text>
            </Pressable>
          </View>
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
    gap: spacing.md,
  },
  headerLeft: {
    gap: spacing.xs,
    flex: 1,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.accent,
  },
  title: {
    ...typography.display,
    fontSize: 28,
  },
  iconBtn: {
    width: 48,
    height: 48,
    borderRadius: radii.control,
    backgroundColor: colors.surface1,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offlineChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface1,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    alignSelf: 'flex-start',
  },
  offlineText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  kpiRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  kpiCard: {
    flex: 1,
    padding: spacing.md,
    gap: spacing.xs,
  },
  kpiTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  kpiValue: {
    ...typography.metricValue,
    fontSize: 22,
  },
  kpiUnit: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  cardGap: {
    gap: spacing.lg,
  },
  macroFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  macroFootText: {
    fontSize: 13,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  numBold: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  inlineAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.accentMuted,
    borderWidth: 1,
    borderColor: colors.accentBorder,
  },
  inlineActionText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.accent,
  },
  cardDesc: {
    ...typography.caption,
  },
  quickSection: {
    gap: spacing.md,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  quickTile: {
    width: '47.5%',
    backgroundColor: colors.surface1,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
    minHeight: 112,
  },
  quickIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.inner,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickTitle: {
    ...typography.bodyMedium,
  },
  quickSub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
});
