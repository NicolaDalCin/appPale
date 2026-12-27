import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { Activity, Flame, History, Trash2, Trophy } from 'lucide-react-native';
import { getServices } from '../services';
import {
  computeExerciseAnalytics,
  estimateE1RM,
  type ExerciseAnalytics,
} from '../services/analytics/progressionEngine';
import { EXERCISE_IMAGE_BASE_URL, type Exercise } from '../types/models';
import {
  getEquipmentLabelIt,
  getLevelLabelIt,
  getMuscleGroupMeta,
  getMuscleLabelIt,
  getPrimaryMuscleGroup,
} from '../utils/muscles';
import { formatItalianDate, formatShortDate } from '../utils/exifDate';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { EmptyState } from '../components/ui/EmptyState';
import { TrendLineChart } from '../components/charts/TrendLineChart';
import { MuscleIconSvg } from '../components/exercises/ExerciseThumbnail';
import type { RootStackParamList } from '../navigation/types';

type RouteT = RouteProp<RootStackParamList, 'ExerciseDetail'>;
type NavT = NativeStackNavigationProp<RootStackParamList>;

type ChartMetric = 'e1rm' | 'weight' | 'volume';

export function ExerciseDetailScreen() {
  const route = useRoute<RouteT>();
  const nav = useNavigation<NavT>();
  const [exercise, setExercise] = useState<Exercise | null>(route.params.exercise ?? null);
  const [analytics, setAnalytics] = useState<ExerciseAnalytics | null>(null);
  const [activeTab, setActiveTab] = useState<'progress' | 'info'>('progress');
  const [chartMetric, setChartMetric] = useState<ChartMetric>('e1rm');
  const [imgFailed, setImgFailed] = useState<Record<number, boolean>>({});

  const load = useCallback(async () => {
    const svc = getServices();
    const [ex, historySets] = await Promise.all([
      exercise ? Promise.resolve(exercise) : svc.exercises.getById(route.params.exerciseId),
      svc.workouts.getExerciseHistorySets(route.params.exerciseId),
    ]);
    if (ex) setExercise(ex);
    setAnalytics(computeExerciseAnalytics(route.params.exerciseId, historySets));
  }, [route.params.exerciseId, exercise]);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load])
  );

  const chartData = useMemo(() => {
    if (!analytics) return { primary: [], secondary: [], unit: 'kg', label: '1RM stimato' };
    const list = analytics.sessionsChronological;
    if (chartMetric === 'e1rm') {
      return {
        primary: list.map((s) => ({ label: formatShortDate(s.dateKey), value: s.bestE1RM })),
        secondary: list.map((s) => ({ label: formatShortDate(s.dateKey), value: s.movingAvgE1RM })),
        unit: 'kg',
        label: '1RM seduta',
      };
    }
    if (chartMetric === 'weight') {
      return {
        primary: list.map((s) => ({ label: formatShortDate(s.dateKey), value: s.maxWeightKg })),
        secondary: list.map((s) => ({ label: formatShortDate(s.dateKey), value: s.movingAvgWeightKg })),
        unit: 'kg',
        label: 'Peso max',
      };
    }
    return {
      primary: list.map((s) => ({ label: formatShortDate(s.dateKey), value: s.totalVolumeKg })),
      secondary: list.map((s) => ({ label: formatShortDate(s.dateKey), value: s.movingAvgVolumeKg })),
      unit: 'kg',
      label: 'Volume seduta',
    };
  }, [analytics, chartMetric]);

  if (!exercise) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.muted}>Caricamento esercizio...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const groupId = getPrimaryMuscleGroup(exercise);
  const groupMeta = getMuscleGroupMeta(groupId);
  const availableImages = (exercise.images ?? []).slice(0, 2);

  const handleDeleteCustom = () => {
    Alert.alert('Elimina esercizio', `Eliminare "${exercise.name}"?`, [
      { text: 'Annulla', style: 'cancel' },
      {
        text: 'Elimina',
        style: 'destructive',
        onPress: async () => {
          await getServices().exercises.deleteCustom(exercise.id);
          nav.goBack();
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Foto di esecuzione affiancate (inizio / fine) */}
        {availableImages.length > 0 && availableImages.some((_, idx) => !imgFailed[idx]) ? (
          <View style={styles.imagesRow}>
            {availableImages.map((imgPath, idx) =>
              imgFailed[idx] ? null : (
                <View key={imgPath} style={styles.imgTile}>
                  <Image
                    source={{ uri: `${EXERCISE_IMAGE_BASE_URL}${imgPath}` }}
                    style={styles.execImg}
                    resizeMode="cover"
                    onError={() => setImgFailed((prev) => ({ ...prev, [idx]: true }))}
                  />
                  <View style={styles.phaseBadge}>
                    <Text style={styles.phaseText}>{idx === 0 ? 'Partenza' : 'Chiusura'}</Text>
                  </View>
                </View>
              )
            )}
          </View>
        ) : (
          <View style={styles.fallbackHero}>
            <MuscleIconSvg group={groupId} size={52} color={groupMeta.color} />
            <Text style={styles.fallbackSub}>
              {groupMeta.label} · {getEquipmentLabelIt(exercise.equipment)}
            </Text>
          </View>
        )}

        {/* Titolo pulito */}
        <View style={styles.titleBlock}>
          <Text style={styles.title}>{exercise.name}</Text>
          <View style={styles.subtitleRow}>
            <View style={[styles.colorDot, { backgroundColor: groupMeta.color }]} />
            <Text style={styles.subtitle}>
              {getMuscleLabelIt(exercise.primaryMuscles[0])} · {getEquipmentLabelIt(exercise.equipment)} ·{' '}
              {getLevelLabelIt(exercise.level)}
            </Text>
          </View>
        </View>

        {/* Switch Progressi & Log | Istruzioni */}
        <View style={styles.segment}>
          <Pressable
            onPress={() => setActiveTab('progress')}
            style={[styles.segBtn, activeTab === 'progress' && styles.segBtnActive]}
          >
            <Text style={[styles.segText, activeTab === 'progress' && styles.segTextActive]}>
              Progressi e Log
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveTab('info')}
            style={[styles.segBtn, activeTab === 'info' && styles.segBtnActive]}
          >
            <Text style={[styles.segText, activeTab === 'info' && styles.segTextActive]}>
              Istruzioni
            </Text>
          </Pressable>
        </View>

        {activeTab === 'progress' ? (
          <View style={styles.sectionGap}>
            {/* 3 Record principali */}
            <View style={styles.kpiRow}>
              <SurfaceCard style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Peso max</Text>
                <Text style={styles.kpiValue}>
                  {analytics?.maxWeightKg ? `${analytics.maxWeightKg}` : '-'}
                  {analytics?.maxWeightKg ? <Text style={styles.kpiUnit}> kg</Text> : null}
                </Text>
                <Text style={styles.kpiDate}>
                  {analytics?.maxWeightDate ? formatShortDate(analytics.maxWeightDate) : 'nessun dato'}
                </Text>
              </SurfaceCard>
              <SurfaceCard style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Volume max</Text>
                <Text style={styles.kpiValue}>
                  {analytics?.maxSessionVolumeKg
                    ? analytics.maxSessionVolumeKg >= 1000
                      ? `${(analytics.maxSessionVolumeKg / 1000).toFixed(1)}t`
                      : `${analytics.maxSessionVolumeKg}`
                    : '-'}
                </Text>
                <Text style={styles.kpiDate}>
                  {analytics?.maxSessionVolumeDate
                    ? formatShortDate(analytics.maxSessionVolumeDate)
                    : 'a seduta'}
                </Text>
              </SurfaceCard>
              <SurfaceCard style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>1RM teorico</Text>
                <Text style={[styles.kpiValue, { color: colors.accent }]}>
                  {analytics?.bestE1RM ? `${analytics.bestE1RM}` : '-'}
                  {analytics?.bestE1RM ? <Text style={styles.kpiUnit}> kg</Text> : null}
                </Text>
                <Text style={styles.kpiDate}>
                  {analytics?.bestE1RMDate ? formatShortDate(analytics.bestE1RMDate) : 'Epley'}
                </Text>
              </SurfaceCard>
            </View>

            {/* Grafico andamento */}
            <SurfaceCard style={styles.card}>
              <View style={styles.chartTop}>
                <Text style={styles.sectionTitle}>Andamento</Text>
                <View style={styles.metricSwitch}>
                  {(
                    [
                      { key: 'e1rm', label: '1RM' },
                      { key: 'weight', label: 'Peso' },
                      { key: 'volume', label: 'Volume' },
                    ] as Array<{ key: ChartMetric; label: string }>
                  ).map((m) => (
                    <Pressable
                      key={m.key}
                      onPress={() => setChartMetric(m.key)}
                      style={[styles.msBtn, chartMetric === m.key && styles.msBtnActive]}
                    >
                      <Text style={[styles.msText, chartMetric === m.key && styles.msTextActive]}>
                        {m.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <TrendLineChart
                points={chartData.primary}
                secondaryPoints={chartData.secondary.length >= 2 ? chartData.secondary : undefined}
                primaryLabel={chartData.label}
                secondaryLabel="Media mobile (3 sed.)"
                unit={chartData.unit}
                accentColor={chartMetric === 'e1rm' ? colors.accent : chartMetric === 'weight' ? colors.secondary : colors.warning}
                secondaryColor={colors.textPrimary}
                height={186}
                emptyLabel="Completa almeno una serie di questo esercizio per vedere il grafico."
              />
            </SurfaceCard>

            {/* Cronologia Log completa */}
            <View style={styles.logSection}>
              <View style={styles.logHeader}>
                <History size={16} color={colors.textSecondary} />
                <Text style={styles.sectionTitle}>
                  Cronologia ({analytics?.sessionsCount ?? 0} sedute)
                </Text>
              </View>

              {!analytics || analytics.sessionsRecentFirst.length === 0 ? (
                <EmptyState
                  icon={<Trophy size={20} color={colors.textSecondary} />}
                  title="Ancora nessun log"
                  description="Quando completi questo esercizio in un allenamento vedrai qui serie, massimali e progressi."
                />
              ) : (
                analytics.sessionsRecentFirst.map((sess) => (
                  <SurfaceCard key={sess.sessionId} style={styles.sessCard}>
                    <View style={styles.sessTop}>
                      <View>
                        <Text style={styles.sessDate}>{formatItalianDate(sess.dateKey)}</Text>
                        <Text style={styles.sessName}>{sess.sessionName}</Text>
                      </View>
                      <View style={styles.sessTotals}>
                        <Text style={styles.sessE1}>1RM {sess.bestE1RM} kg</Text>
                        <Text style={styles.sessVol}>{sess.totalVolumeKg.toLocaleString('it-IT')} kg vol.</Text>
                      </View>
                    </View>
                    <View style={styles.setsList}>
                      {sess.sets.map((s) => (
                        <View key={s.setId} style={styles.setLine}>
                          <Text style={styles.setNum}>S{s.setNumber}</Text>
                          <Text style={styles.setPerf}>
                            {s.weightKg} kg × {s.reps}
                          </Text>
                          <View style={styles.setMetaRight}>
                            {s.rpe != null ? (
                              <Text style={styles.setRpe}>RPE {s.rpe}</Text>
                            ) : null}
                            {s.isFailure ? <Flame size={12} color={colors.warning} /> : null}
                            <Text style={styles.setE1}>
                              {estimateE1RM(s.weightKg, s.reps)} kg
                            </Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  </SurfaceCard>
                ))
              )}
            </View>
          </View>
        ) : (
          <View style={styles.sectionGap}>
            <SurfaceCard style={styles.card}>
              <Text style={styles.sectionTitle}>Muscoli coinvolti</Text>
              <Text style={styles.subNote}>
                Nel recap distretti i primari valgono 1.0 serie e i secondari 0.3 serie. La progressione 1RM conta solo sul primario.
              </Text>
              <View style={styles.tagWrap}>
                {exercise.primaryMuscles.map((m) => (
                  <View key={m} style={[styles.tag, styles.tagPrimary]}>
                    <Text style={[styles.tagText, { color: colors.accent }]}>
                      {getMuscleLabelIt(m)} · 1.0x
                    </Text>
                  </View>
                ))}
                {exercise.secondaryMuscles.map((m) => (
                  <View key={m} style={styles.tag}>
                    <Text style={styles.tagText}>
                      {getMuscleLabelIt(m)} · 0.3x
                    </Text>
                  </View>
                ))}
              </View>
            </SurfaceCard>

            <SurfaceCard style={styles.card}>
              <Text style={styles.sectionTitle}>Esecuzione</Text>
              {exercise.instructions.length === 0 ? (
                <Text style={styles.muted}>Nessuna istruzione disponibile.</Text>
              ) : (
                exercise.instructions.map((step, idx) => (
                  <View key={idx} style={styles.stepRow}>
                    <Text style={styles.stepNum}>{idx + 1}.</Text>
                    <Text style={styles.stepText}>{step}</Text>
                  </View>
                ))
              )}
            </SurfaceCard>
          </View>
        )}

        <TactileButton
          label="Analizza curva biomeccanica"
          variant="surface"
          icon={<Activity size={17} color={colors.accent} />}
          onPress={() =>
            nav.navigate('BiomechanicsLab', {
              exerciseId: exercise.id,
              exerciseName: exercise.name,
            })
          }
        />

        {exercise.isCustom ? (
          <TactileButton
            label="Elimina esercizio personale"
            variant="danger"
            icon={<Trash2 size={16} color={colors.danger} />}
            onPress={handleDeleteCustom}
          />
        ) : null}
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
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  imagesRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  imgTile: {
    flex: 1,
    height: 170,
    borderRadius: radii.card,
    overflow: 'hidden',
    backgroundColor: colors.surface1,
    borderWidth: 1,
    borderColor: colors.imageOutline,
  },
  execImg: {
    width: '100%',
    height: '100%',
  },
  phaseBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: colors.overlay,
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  phaseText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  fallbackHero: {
    height: 140,
    borderRadius: radii.card,
    backgroundColor: colors.surface1,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  fallbackSub: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  titleBlock: {
    gap: 6,
  },
  title: {
    ...typography.title,
    fontSize: 23,
  },
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  colorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  subtitle: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.surface1,
    borderRadius: radii.control,
    padding: 3,
    gap: 3,
  },
  segBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: radii.sm + 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segBtnActive: {
    backgroundColor: colors.surface3,
  },
  segText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  segTextActive: {
    color: colors.textPrimary,
  },
  sectionGap: {
    gap: spacing.lg,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  kpiCard: {
    flex: 1,
    padding: spacing.md,
    gap: 3,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: colors.textMuted,
  },
  kpiValue: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  kpiUnit: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  kpiDate: {
    fontSize: 11,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  card: {
    gap: spacing.md,
  },
  chartTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.section,
  },
  metricSwitch: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderRadius: radii.sm,
    padding: 2,
    gap: 2,
  },
  msBtn: {
    paddingHorizontal: 10,
    minHeight: 30,
    borderRadius: 6,
    justifyContent: 'center',
  },
  msBtnActive: {
    backgroundColor: colors.surface3,
  },
  msText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
  },
  msTextActive: {
    color: colors.textPrimary,
  },
  logSection: {
    gap: spacing.sm,
  },
  logHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  sessCard: {
    gap: spacing.sm,
  },
  sessTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  sessDate: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  sessName: {
    fontSize: 12,
    color: colors.textMuted,
  },
  sessTotals: {
    alignItems: 'flex-end',
    gap: 2,
  },
  sessE1: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.accent,
    fontVariant: ['tabular-nums'],
  },
  sessVol: {
    fontSize: 11,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  setsList: {
    gap: 6,
  },
  setLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  setNum: {
    width: 26,
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  setPerf: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  setMetaRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  setRpe: {
    fontSize: 11,
    color: colors.secondary,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  setE1: {
    width: 58,
    textAlign: 'right',
    fontSize: 12,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  subNote: {
    fontSize: 12,
    color: colors.textMuted,
    lineHeight: 18,
  },
  tagWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tag: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tagPrimary: {
    backgroundColor: colors.accentMuted,
    borderColor: colors.accentBorder,
  },
  tagText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  stepRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  stepNum: {
    width: 20,
    fontSize: 14,
    fontWeight: '600',
    color: colors.accent,
    fontVariant: ['tabular-nums'],
  },
  stepText: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.textSecondary,
    flex: 1,
  },
  muted: {
    color: colors.textSecondary,
  },
});
