import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ChevronRight, TrendingUp } from 'lucide-react-native';
import { getServices } from '../services';
import {
  computeMuscleProgression,
  computePeriodComparisonStats,
  computeRadarMuscleDistribution,
  type HistoricalSetEntry,
  type ProgressionWindowMonths,
} from '../services/analytics/progressionEngine';
import type { Exercise, WorkoutSession } from '../types/models';
import { formatDurationHuman } from '../utils/exifDate';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { MuscleRadarChart } from '../components/charts/MuscleRadarChart';
import type { RootStackParamList } from '../navigation/types';

type NavT = NativeStackNavigationProp<RootStackParamList>;

const RANGES: Array<{ label: string; days: number | null }> = [
  { label: '7g', days: 7 },
  { label: '30g', days: 30 },
  { label: '90g', days: 90 },
  { label: 'Tutto', days: null },
];

const PROGRESSION_WINDOWS: Array<{ label: string; months: ProgressionWindowMonths }> = [
  { label: '1M', months: 1 },
  { label: '3M', months: 3 },
  { label: '6M', months: 6 },
  { label: '12M', months: 12 },
];

function fmtVol(kg: number): string {
  const abs = Math.abs(kg);
  if (abs >= 1000) return `${(kg / 1000).toFixed(abs >= 10000 ? 0 : 1)}k kg`;
  return `${Math.round(kg)} kg`;
}

function Delta({ val, fmt }: { val: number | null; fmt: (n: number) => string }) {
  if (val == null || val === 0) return null;
  const up = val > 0;
  return (
    <Text style={[styles.delta, { color: up ? colors.accent : colors.danger }]}>
      {up ? '↑ ' : '↓ '}
      {fmt(Math.abs(val))}
    </Text>
  );
}

export function MuscleRecapScreen() {
  const nav = useNavigation<NavT>();
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [allSets, setAllSets] = useState<HistoricalSetEntry[]>([]);
  const [exerciseMap, setExerciseMap] = useState<Map<string, Exercise>>(new Map());
  const [rangeDays, setRangeDays] = useState<number | null>(30);
  const [progMonths, setProgMonths] = useState<ProgressionWindowMonths>(3);
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
  const autoPickedRangeRef = useRef(false);

  const load = useCallback(async () => {
    const svc = getServices();
    const [recent, sets, exercises] = await Promise.all([
      svc.workouts.listRecentSessions(500),
      svc.workouts.getAllCompletedSetsWithDate(),
      svc.exercises.search({ limit: 1500 }),
    ]);
    const map = new Map<string, Exercise>();
    for (const ex of exercises) map.set(ex.id, ex);
    setSessions(recent);
    setAllSets(sets);
    setExerciseMap(map);

    if (!autoPickedRangeRef.current && recent.length > 0) {
      autoPickedRangeRef.current = true;
      const s30 = computePeriodComparisonStats(recent, 30);
      if (s30.workouts === 0) {
        const s90 = computePeriodComparisonStats(recent, 90);
        setRangeDays(s90.workouts > 0 ? 90 : null);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load])
  );

  const radarData = useMemo(
    () => computeRadarMuscleDistribution(allSets, exerciseMap, rangeDays),
    [allSets, exerciseMap, rangeDays]
  );

  const periodStats = useMemo(
    () => computePeriodComparisonStats(sessions, rangeDays),
    [sessions, rangeDays]
  );

  const progressionRows = useMemo(
    () => computeMuscleProgression(allSets, exerciseMap, progMonths),
    [allSets, exerciseMap, progMonths]
  );

  const maxAbsPct = useMemo(
    () => Math.max(5, ...progressionRows.map((r) => Math.abs(r.deltaPct))),
    [progressionRows]
  );

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <SurfaceCard style={styles.card}>
          <Text style={styles.sectionTitle}>Distribuzione dei muscoli</Text>
          <View style={styles.switchRow}>
            {RANGES.map((r) => (
              <Pressable
                key={r.label}
                onPress={() => setRangeDays(r.days)}
                style={[styles.swBtn, rangeDays === r.days && styles.swBtnActive]}
              >
                <Text style={[styles.swText, rangeDays === r.days && styles.swTextActive]}>
                  {r.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <MuscleRadarChart data={radarData} showPrevious={rangeDays != null} />
        </SurfaceCard>

        {/* Griglia 2x2 KPI periodo */}
        <View style={styles.grid2x2}>
          <SurfaceCard style={styles.kpiTile}>
            <Text style={styles.kpiLbl}>Allenamenti</Text>
            <Text style={styles.kpiVal}>{periodStats.workouts}</Text>
            <Delta val={periodStats.deltaWorkouts} fmt={(n) => `${Math.round(n)}`} />
          </SurfaceCard>
          <SurfaceCard style={styles.kpiTile}>
            <Text style={styles.kpiLbl}>Durata</Text>
            <Text style={styles.kpiVal}>{formatDurationHuman(periodStats.durationSec)}</Text>
            <Delta val={periodStats.deltaDurationSec} fmt={formatDurationHuman} />
          </SurfaceCard>
          <SurfaceCard style={styles.kpiTile}>
            <Text style={styles.kpiLbl}>Volume</Text>
            <Text style={styles.kpiVal}>{fmtVol(periodStats.volumeKg)}</Text>
            <Delta val={periodStats.deltaVolumeKg} fmt={fmtVol} />
          </SurfaceCard>
          <SurfaceCard style={styles.kpiTile}>
            <Text style={styles.kpiLbl}>Serie</Text>
            <Text style={styles.kpiVal}>{periodStats.sets}</Text>
            <Delta val={periodStats.deltaSets} fmt={(n) => `${Math.round(n)}`} />
          </SurfaceCard>
        </View>

        {/* Progressione 1RM solo primario */}
        <SurfaceCard style={styles.card}>
          <View style={styles.headerRow}>
            <Text style={styles.sectionTitle}>Progressi forza (1RM)</Text>
            <TrendingUp size={18} color={colors.accent} />
          </View>

          <View style={styles.switchRow}>
            {PROGRESSION_WINDOWS.map((w) => (
              <Pressable
                key={w.label}
                onPress={() => setProgMonths(w.months)}
                style={[styles.swBtn, progMonths === w.months && styles.swBtnActive]}
              >
                <Text style={[styles.swText, progMonths === w.months && styles.swTextActive]}>
                  {w.label}
                </Text>
              </Pressable>
            ))}
          </View>

          {progressionRows.length === 0 ? (
            <Text style={styles.emptySmall}>Completa almeno 2 sedute per esercizio.</Text>
          ) : (
            <View style={styles.progList}>
              {progressionRows.map((row) => {
                const positive = row.deltaPct >= 0;
                const widthPct = Math.min(100, Math.max(8, (Math.abs(row.deltaPct) / maxAbsPct) * 100));
                const isOpen = expandedGroup === row.group;
                return (
                  <View key={row.group} style={styles.progItem}>
                    <Pressable
                      onPress={() =>
                        setExpandedGroup((curr) => (curr === row.group ? null : row.group))
                      }
                      style={styles.progTop}
                    >
                      <View style={styles.progLeft}>
                        <View style={[styles.dot, { backgroundColor: row.color }]} />
                        <Text style={styles.progName}>{row.label}</Text>
                      </View>
                      <Text
                        style={[
                          styles.progDelta,
                          { color: positive ? colors.accent : colors.danger },
                        ]}
                      >
                        {positive ? '+' : ''}
                        {row.deltaPct.toFixed(1)}%
                      </Text>
                    </Pressable>
                    <View style={styles.track}>
                      <View
                        style={[
                          styles.fill,
                          { width: `${widthPct}%`, backgroundColor: positive ? row.color : colors.danger },
                        ]}
                      />
                    </View>
                    {isOpen ? (
                      <View style={styles.breakdown}>
                        {row.exerciseBreakdown.map((ex) => (
                          <Pressable
                            key={ex.exerciseId}
                            onPress={() =>
                              nav.navigate('ExerciseDetail', { exerciseId: ex.exerciseId })
                            }
                            style={styles.breakRow}
                          >
                            <Text style={styles.breakName} numberOfLines={1}>
                              {ex.exerciseName}
                            </Text>
                            <Text
                              style={[
                                styles.breakPct,
                                { color: ex.deltaPct >= 0 ? colors.accent : colors.danger },
                              ]}
                            >
                              {ex.deltaPct >= 0 ? '+' : ''}
                              {ex.deltaPct.toFixed(1)}%
                            </Text>
                            <ChevronRight size={14} color={colors.textMuted} />
                          </Pressable>
                        ))}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}
        </SurfaceCard>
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
    gap: spacing.md,
    paddingBottom: spacing.xxxl,
  },
  card: {
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    ...typography.title,
    fontSize: 19,
  },
  switchRow: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderRadius: radii.control,
    padding: 3,
    gap: 3,
  },
  swBtn: {
    flex: 1,
    minHeight: 34,
    borderRadius: radii.sm + 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swBtnActive: {
    backgroundColor: colors.surface3,
  },
  swText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textMuted,
  },
  swTextActive: {
    color: colors.textPrimary,
  },
  grid2x2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  kpiTile: {
    width: '48.6%',
    padding: spacing.md + 2,
    gap: 3,
  },
  kpiLbl: {
    fontSize: 12,
    color: colors.textMuted,
  },
  kpiVal: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  delta: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  emptySmall: {
    fontSize: 13,
    color: colors.textMuted,
  },
  progList: {
    gap: spacing.md,
  },
  progItem: {
    gap: 6,
  },
  progTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  progName: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  progDelta: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 6,
    borderRadius: 999,
    backgroundColor: colors.surface2,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 999,
  },
  breakdown: {
    backgroundColor: colors.bg,
    borderRadius: radii.inner,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
  },
  breakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  breakName: {
    flex: 1,
    fontSize: 13,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  breakPct: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
