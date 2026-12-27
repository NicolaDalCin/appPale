import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { BarChart3, ChevronRight, TrendingUp } from 'lucide-react-native';
import { getServices } from '../services';
import {
  computeMuscleProgression,
  computeMuscleVolumeDistribution,
  type HistoricalSetEntry,
  type ProgressionWindowMonths,
} from '../services/analytics/progressionEngine';
import type { Exercise } from '../types/models';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { EmptyState } from '../components/ui/EmptyState';
import { MusclePieChart } from '../components/charts/MusclePieChart';
import type { RootStackParamList } from '../navigation/types';

type NavT = NativeStackNavigationProp<RootStackParamList>;

const VOLUME_RANGES: Array<{ label: string; days: number | null }> = [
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

export function MuscleRecapScreen() {
  const nav = useNavigation<NavT>();
  const [allSets, setAllSets] = useState<HistoricalSetEntry[]>([]);
  const [exerciseMap, setExerciseMap] = useState<Map<string, Exercise>>(new Map());
  const [volumeDays, setVolumeDays] = useState<number | null>(30);
  const [progMonths, setProgMonths] = useState<ProgressionWindowMonths>(3);
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);

  const load = useCallback(async () => {
    const svc = getServices();
    const [sets, exercises] = await Promise.all([
      svc.workouts.getAllCompletedSetsWithDate(),
      svc.exercises.search({ limit: 1500 }),
    ]);
    const map = new Map<string, Exercise>();
    for (const ex of exercises) {
      map.set(ex.id, ex);
    }
    setAllSets(sets);
    setExerciseMap(map);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load])
  );

  const volumeSlices = useMemo(
    () => computeMuscleVolumeDistribution(allSets, exerciseMap, volumeDays),
    [allSets, exerciseMap, volumeDays]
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
        {/* Sezione 1: Distretti più allenati (Grafico a Torta) */}
        <SurfaceCard style={styles.card}>
          <View style={styles.headerRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.sectionTitle}>Distretti più allenati</Text>
              <Text style={styles.sectionSub}>
                Primario 1.0 serie · Secondario 0.3 serie
              </Text>
            </View>
          </View>

          <View style={styles.switchRow}>
            {VOLUME_RANGES.map((r) => (
              <Pressable
                key={r.label}
                onPress={() => setVolumeDays(r.days)}
                style={[styles.swBtn, volumeDays === r.days && styles.swBtnActive]}
              >
                <Text style={[styles.swText, volumeDays === r.days && styles.swTextActive]}>
                  {r.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <MusclePieChart slices={volumeSlices} />

          <Text style={styles.footnote}>
            Esempio: una serie di panca piana conta 1.0 per il Petto e 0.3 per i Tricipiti. Tocca uno spicchio o una riga per il dettaglio.
          </Text>
        </SurfaceCard>

        {/* Sezione 2: Distretti migliorati di più (Solo 1RM media mobile, solo primario) */}
        <SurfaceCard style={styles.card}>
          <View style={styles.headerRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.sectionTitle}>Progressione forza (1RM)</Text>
              <Text style={styles.sectionSub}>
                Solo distretto principale · Media mobile (3 sedute)
              </Text>
            </View>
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
            <EmptyState
              icon={<BarChart3 size={20} color={colors.textSecondary} />}
              title="Servono almeno 2 sedute"
              description="Quando ripeterai un esercizio almeno due volte vedrai qui quali distretti stanno crescendo di più in 1RM."
            />
          ) : (
            <View style={styles.progList}>
              {progressionRows.map((row) => {
                const positive = row.deltaPct >= 0;
                const barWidthPct = Math.min(
                  100,
                  Math.max(8, (Math.abs(row.deltaPct) / maxAbsPct) * 100)
                );
                const isOpen = expandedGroup === row.group;
                return (
                  <View key={row.group} style={styles.progItem}>
                    <Pressable
                      onPress={() => setExpandedGroup((curr) => (curr === row.group ? null : row.group))}
                      style={styles.progTop}
                    >
                      <View style={styles.progLeft}>
                        <View style={[styles.dot, { backgroundColor: row.color }]} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.progName}>{row.label}</Text>
                          <Text style={styles.progMeta}>
                            {row.exercisesCount} es. · {row.sessionsCount} sed.
                            {row.usedFallbackWindow ? ' · storico parziale' : ''}
                          </Text>
                        </View>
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
                          {
                            width: `${barWidthPct}%`,
                            backgroundColor: positive ? row.color : colors.danger,
                          },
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
                            <View style={{ flex: 1, gap: 1 }}>
                              <Text style={styles.breakName} numberOfLines={1}>
                                {ex.exerciseName}
                              </Text>
                              <Text style={styles.breakSub}>
                                {ex.baselineE1RM} → {ex.currentE1RM} kg (1RM medio)
                              </Text>
                            </View>
                            <Text
                              style={[
                                styles.breakPct,
                                { color: ex.deltaPct >= 0 ? colors.accent : colors.danger },
                              ]}
                            >
                              {ex.deltaPct >= 0 ? '+' : ''}
                              {ex.deltaPct.toFixed(1)}%
                            </Text>
                            <ChevronRight size={15} color={colors.textMuted} />
                          </Pressable>
                        ))}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}

          <Text style={styles.footnote}>
            Se migliori del 5% in panca piana, il progresso viene attribuito solo al Petto (non ai Tricipiti). La media mobile riduce il peso di una singola giornata storta.
          </Text>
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
    gap: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  card: {
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.title,
    fontSize: 19,
  },
  sectionSub: {
    fontSize: 13,
    color: colors.textSecondary,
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
    minHeight: 36,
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
  footnote: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.textMuted,
  },
  progList: {
    gap: spacing.md,
  },
  progItem: {
    gap: spacing.xs + 2,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  progTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  progLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    flex: 1,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  progName: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  progMeta: {
    fontSize: 12,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  progDelta: {
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 7,
    borderRadius: 999,
    backgroundColor: colors.surface2,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 999,
  },
  breakdown: {
    marginTop: spacing.xs,
    backgroundColor: colors.bg,
    borderRadius: radii.inner,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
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
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  breakSub: {
    fontSize: 11,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  breakPct: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
