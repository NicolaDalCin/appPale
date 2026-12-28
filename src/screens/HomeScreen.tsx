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
  Dumbbell,
  Play,
  Radar,
  ScanLine,
  Settings,
  Sparkles,
  TrendingUp,
  AlertTriangle,
  Scale,
} from 'lucide-react-native';
import { getServices } from '../services';
import { generateCoachInsights, type CoachInsight } from '../services/analytics/coachEngine';
import type {
  DailyNutritionSummary,
  Exercise,
  NutritionGoals,
  WorkoutSession,
  WorkoutStats,
} from '../types/models';
import { toLocalDateString } from '../utils/exifDate';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { EmptyState } from '../components/ui/EmptyState';
import { MacroRings } from '../components/charts/MacroRings';
import { SessionSummaryCard } from '../components/workout/SessionSummaryCard';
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
  const [lastSession, setLastSession] = useState<WorkoutSession | null>(null);
  const [activeSession, setActiveSession] = useState<WorkoutSession | null>(null);
  const [exerciseMap, setExerciseMap] = useState<Map<string, Exercise>>(new Map());
  const [coachInsights, setCoachInsights] = useState<CoachInsight[]>([]);
  const [coachExpanded, setCoachExpanded] = useState(false);

  const load = useCallback(async () => {
    const svc = getServices();
    const today = toLocalDateString();
    const [
      profile,
      nutSummary,
      nutGoals,
      wkStats,
      recent,
      active,
      catalog,
      recentNutritionDays,
      bodyMetrics,
      allSets,
    ] = await Promise.all([
      svc.profile.getProfile(),
      svc.nutrition.getDailySummary(today),
      svc.nutrition.getGoals(),
      svc.workouts.getStats(),
      svc.workouts.listRecentSessions(30),
      svc.workouts.getActiveSession(),
      svc.exercises.search({ limit: 2000 }),
      svc.nutrition.listRecentDailyTotals(14),
      svc.progress.listBodyMetrics(10),
      svc.workouts.getAllCompletedSetsWithDate(),
    ]);
    const map = new Map<string, Exercise>();
    for (const e of catalog) map.set(e.id, e);
    setDisplayName(profile.displayName);
    setSummary(nutSummary);
    setGoals(nutGoals);
    setStats(wkStats);
    setLastSession(recent[0] ?? null);
    setActiveSession(active);
    setExerciseMap(map);
    setCoachInsights(
      generateCoachInsights({
        profile,
        recentNutritionDays,
        bodyMetrics,
        sessions: recent,
        allSets,
        exerciseLookup: map,
      })
    );
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load])
  );

  const weekdayLabel = new Date().toLocaleDateString('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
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

        <View style={styles.statsStrip}>
          <View style={styles.statCell}>
            <Text style={styles.statNum}>{stats.streakDays}</Text>
            <Text style={styles.statLbl}>Streak</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCell}>
            <Text style={styles.statNum}>{stats.sessionsThisWeek}</Text>
            <Text style={styles.statLbl}>7 giorni</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCell}>
            <Text style={styles.statNum}>
              {stats.volumeThisWeekKg >= 1000
                ? `${(stats.volumeThisWeekKg / 1000).toFixed(1)}t`
                : `${stats.volumeThisWeekKg}kg`}
            </Text>
            <Text style={styles.statLbl}>Volume 7g</Text>
          </View>
        </View>

        {/* Banner compatto se c'è una sessione attiva */}
        {activeSession ? (
          <SurfaceCard accented style={styles.activeCard}>
            <View style={styles.cardHeader}>
              <Text style={styles.activeTitle} numberOfLines={1}>
                {activeSession.name}
              </Text>
              <Text style={styles.activeTag}>In corso</Text>
            </View>
            <TactileButton
              label="Riprendi allenamento"
              compact
              onPress={() => rootNav.navigate('ActiveWorkout', { sessionId: activeSession.id })}
              icon={<Play size={15} color={colors.onAccent} fill={colors.onAccent} />}
            />
          </SurfaceCard>
        ) : null}

        {/* Coach AI Proattivo */}
        {coachInsights.length > 0 ? (
          <SurfaceCard style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.coachTitleRow}>
                <Sparkles size={17} color={colors.accent} />
                <Text style={styles.cardTitle}>Coach</Text>
              </View>
              {coachInsights.length > 3 ? (
                <Pressable onPress={() => setCoachExpanded((e) => !e)} hitSlop={8}>
                  <Text style={styles.linkText}>
                    {coachExpanded ? 'Meno' : `Tutti (${coachInsights.length})`}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.coachList}>
              {(coachExpanded ? coachInsights : coachInsights.slice(0, 3)).map((ins) => {
                const toneColor =
                  ins.tone === 'warning'
                    ? colors.warning
                    : ins.tone === 'accent'
                      ? colors.accent
                      : colors.secondary;
                const IconComp =
                  ins.category === 'nutrition'
                    ? Scale
                    : ins.category === 'plateau'
                      ? AlertTriangle
                      : ins.category === 'momentum'
                        ? TrendingUp
                        : Sparkles;
                return (
                  <View key={ins.id} style={styles.coachItem}>
                    <View style={[styles.coachIconWrap, { borderColor: toneColor }]}>
                      <IconComp size={14} color={toneColor} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.coachItemTitle}>{ins.title}</Text>
                      <Text style={styles.coachItemMsg}>{ins.message}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </SurfaceCard>
        ) : null}

        {/* Ultimo allenamento (sostituisce Prossimo allenamento) */}
        {lastSession ? (
          <SessionSummaryCard
            session={lastSession}
            exerciseMap={exerciseMap}
            kicker="Ultimo allenamento"
            onPressHeader={() =>
              rootNav.navigate('WorkoutDetail', {
                sessionId: lastSession.id,
                session: lastSession,
              })
            }
          />
        ) : (
          <EmptyState
            icon={<Dumbbell size={22} color={colors.textSecondary} />}
            title="Nessun allenamento"
            description="Inizia una sessione o importa da Hevy."
            actionLabel="Vai ad Allenamento"
            onAction={() => tabNav.navigate('WorkoutTab')}
          />
        )}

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

        {/* Scorciatoie pulite */}
        <View style={styles.quickList}>
          <Pressable
            onPress={() => rootNav.navigate('MuscleRecap')}
            style={styles.quickRow}
          >
            <Radar size={18} color={colors.secondary} />
            <Text style={styles.quickLabel}>Distribuzione muscoli</Text>
            <ChevronRight size={16} color={colors.textMuted} />
          </Pressable>
          <View style={styles.quickSep} />
          <Pressable
            onPress={() => rootNav.navigate('LoadConverter')}
            style={styles.quickRow}
          >
            <ArrowLeftRight size={18} color={colors.accent} />
            <Text style={styles.quickLabel}>Convertitore carico</Text>
            <ChevronRight size={16} color={colors.textMuted} />
          </Pressable>
          <View style={styles.quickSep} />
          <Pressable
            onPress={() => rootNav.navigate('MachineScanner')}
            style={styles.quickRow}
          >
            <ScanLine size={18} color={colors.textPrimary} />
            <Text style={styles.quickLabel}>Scanner macchinario</Text>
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
  activeCard: {
    gap: spacing.sm,
  },
  activeTitle: {
    ...typography.section,
    flex: 1,
  },
  activeTag: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.accent,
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
  cardTitle: {
    ...typography.title,
    fontSize: 19,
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
    minHeight: 52,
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
  coachTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  coachList: {
    gap: spacing.sm + 2,
  },
  coachItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm + 2,
    backgroundColor: colors.bg,
    borderRadius: radii.inner,
    padding: spacing.sm + 2,
  },
  coachIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  coachItemTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  coachItemMsg: {
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.textSecondary,
  },
});
