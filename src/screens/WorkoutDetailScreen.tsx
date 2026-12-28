import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { Flame } from 'lucide-react-native';
import { getServices } from '../services';
import type { Exercise, WorkoutSession, WorkoutSet } from '../types/models';
import { formatDurationHuman, formatItalianDate } from '../utils/exifDate';
import { estimateE1RM } from '../services/analytics/progressionEngine';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { ExerciseThumbnail } from '../components/exercises/ExerciseThumbnail';
import type { RootStackParamList } from '../navigation/types';

type RouteT = RouteProp<RootStackParamList, 'WorkoutDetail'>;
type NavT = NativeStackNavigationProp<RootStackParamList>;

export function WorkoutDetailScreen() {
  const route = useRoute<RouteT>();
  const nav = useNavigation<NavT>();
  const [session, setSession] = useState<WorkoutSession | null>(route.params.session ?? null);
  const [exerciseMap, setExerciseMap] = useState<Map<string, Exercise>>(new Map());

  useEffect(() => {
    const svc = getServices();
    Promise.all([
      session ? Promise.resolve(session) : svc.workouts.getSessionById(route.params.sessionId),
      svc.exercises.search({ limit: 1200 }),
    ])
      .then(([s, list]) => {
        if (s) setSession(s);
        const map = new Map<string, Exercise>();
        for (const e of list) map.set(e.id, e);
        setExerciseMap(map);
      })
      .catch(() => {});
  }, [route.params.sessionId, session]);

  const groups = useMemo(() => {
    if (!session) return [];
    const order: string[] = [];
    const byId = new Map<string, { exerciseId: string; exerciseName: string; sets: WorkoutSet[] }>();
    for (const s of session.sets) {
      if (!byId.has(s.exerciseId)) {
        order.push(s.exerciseId);
        byId.set(s.exerciseId, {
          exerciseId: s.exerciseId,
          exerciseName: s.exerciseName,
          sets: [],
        });
      }
      byId.get(s.exerciseId)!.sets.push(s);
    }
    return order.map((id) => byId.get(id)!);
  }, [session]);

  if (!session) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.muted}>Caricamento...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.headerBlock}>
          <Text style={styles.title}>{session.name}</Text>
          <View style={styles.metaLine}>
            <Text style={styles.date}>
              {formatItalianDate((session.finishedAt ?? session.startedAt).slice(0, 10))}
            </Text>
            {session.gymName ? (
              <View style={styles.gymBadge}>
                <Text style={styles.gymTxt}>{session.gymName}</Text>
              </View>
            ) : null}
            {session.excludeFrom1RM ? (
              <View style={styles.exclBadge}>
                <Text style={styles.exclTxt}>Esclusa da 1RM</Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.kpiRow}>
          <SurfaceCard style={styles.kpi}>
            <Text style={styles.kpiLbl}>Tempo</Text>
            <Text style={styles.kpiVal}>{formatDurationHuman(session.durationSec)}</Text>
          </SurfaceCard>
          <SurfaceCard style={styles.kpi}>
            <Text style={styles.kpiLbl}>Volume</Text>
            <Text style={styles.kpiVal}>
              {session.totalVolumeKg.toLocaleString('it-IT')} kg
            </Text>
          </SurfaceCard>
          <SurfaceCard style={styles.kpi}>
            <Text style={styles.kpiLbl}>Serie</Text>
            <Text style={styles.kpiVal}>
              {session.sets.filter((s) => s.completed).length}
            </Text>
          </SurfaceCard>
        </View>

        {groups.map((g) => (
          <SurfaceCard key={g.exerciseId} style={styles.exCard}>
            <Pressable
              onPress={() => nav.navigate('ExerciseDetail', { exerciseId: g.exerciseId })}
              style={styles.exHeader}
            >
              <ExerciseThumbnail
                exercise={exerciseMap.get(g.exerciseId)}
                size={44}
                shape="circle"
              />
              <Text style={styles.exName} numberOfLines={2}>
                {g.exerciseName}
              </Text>
            </Pressable>

            <View style={styles.setsCol}>
              {g.sets.map((s) => (
                <View key={s.id} style={styles.setRow}>
                  <Text style={styles.setNum}>{s.setNumber}</Text>
                  <Text style={styles.setPerf}>
                    {s.weightKg} kg × {s.reps}
                  </Text>
                  <View style={styles.setRight}>
                    {s.rpe != null ? <Text style={styles.rpe}>RPE {s.rpe}</Text> : null}
                    {s.isFailure ? <Flame size={13} color={colors.warning} /> : null}
                    <Text style={styles.e1rm}>
                      {estimateE1RM(s.weightKg, s.reps)} kg
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </SurfaceCard>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  muted: {
    color: colors.textSecondary,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxxl,
  },
  headerBlock: {
    gap: 2,
  },
  title: {
    ...typography.display,
    fontSize: 26,
  },
  date: {
    fontSize: 13,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  gymBadge: {
    backgroundColor: colors.secondaryMuted,
    borderRadius: radii.sm,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  gymTxt: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.secondary,
  },
  exclBadge: {
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    borderRadius: radii.sm,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  exclTxt: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.warning,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  kpi: {
    flex: 1,
    padding: spacing.md,
    gap: 2,
  },
  kpiLbl: {
    fontSize: 11,
    color: colors.textMuted,
  },
  kpiVal: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  exCard: {
    gap: spacing.md,
  },
  exHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  exName: {
    ...typography.section,
    flex: 1,
  },
  setsCol: {
    gap: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 28,
  },
  setNum: {
    width: 24,
    fontSize: 13,
    fontWeight: '600',
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  setPerf: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  setRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rpe: {
    fontSize: 12,
    color: colors.secondary,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  e1rm: {
    width: 64,
    textAlign: 'right',
    fontSize: 13,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
});
