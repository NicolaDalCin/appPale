import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { ArrowLeftRight, CheckCircle2, ChevronDown } from 'lucide-react-native';
import { getServices } from '../services';
import {
  analyzeForceCurve,
  compareAndConvertLoad,
  compareHypertrophyProfiles,
  getFitnessGoalLabelIt,
  getProfileCurveAndStretchBadge,
} from '../services/biomechanics/biomechanicsEngine';
import type { BiomechanicsProfile, Exercise, FitnessGoal } from '../types/models';
import { getPrimaryMuscleGroup } from '../utils/muscles';
import {
  areProfilesComparable,
  buildDefaultProfileForExercise,
  classifyMovementPattern,
  getMovementPatternLabelIt,
  getProfileMovementPattern,
} from '../utils/movementPattern';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { ChipFilter } from '../components/ui/ChipFilter';
import { ForceCurveChart } from '../components/charts/ForceCurveChart';
import { ExerciseThumbnail } from '../components/exercises/ExerciseThumbnail';
import { ExercisePickerModal } from '../components/exercises/ExercisePickerModal';
import { useToast } from '../components/ui/Toast';
import type { RootStackParamList } from '../navigation/types';

type RouteT = RouteProp<RootStackParamList, 'LoadConverter'>;
type NavT = NativeStackNavigationProp<RootStackParamList>;

export function LoadConverterScreen() {
  const route = useRoute<RouteT>();
  const nav = useNavigation<NavT>();
  const { showToast } = useToast();

  const [savedProfiles, setSavedProfiles] = useState<BiomechanicsProfile[]>([]);
  const [exerciseMap, setExerciseMap] = useState<Map<string, Exercise>>(new Map());
  const [sourceProfile, setSourceProfile] = useState<BiomechanicsProfile | null>(null);
  const [targetProfile, setTargetProfile] = useState<BiomechanicsProfile | null>(null);
  const [fitnessGoal, setFitnessGoal] = useState<FitnessGoal>('hypertrophy');
  const [loadText, setLoadText] = useState(
    String(route.params?.sourceWeightKg ?? route.params?.activeSwap?.currentWeightKg ?? 60)
  );
  const [mode, setMode] = useState<'work' | 'peak' | 'equal10'>('work');

  const [pickerTarget, setPickerTarget] = useState<'source' | 'target' | null>(null);

  useEffect(() => {
    const svc = getServices();
    Promise.all([
      svc.biomechanics.listProfiles(),
      svc.exercises.search({ limit: 2000 }),
      svc.profile.getProfile(),
    ])
      .then(([profiles, catalog, prof]) => {
        setFitnessGoal(prof.fitnessGoal);
        const exMap = new Map<string, Exercise>();
        for (const ex of catalog) exMap.set(ex.id, ex);
        setSavedProfiles(profiles);
        setExerciseMap(exMap);

        let initialSource: BiomechanicsProfile | null = null;
        if (route.params?.sourceProfileId) {
          initialSource =
            profiles.find((p) => p.id === route.params?.sourceProfileId) ?? null;
        }
        if (!initialSource && route.params?.activeSwap?.oldExerciseId) {
          const oldEx = exMap.get(route.params.activeSwap.oldExerciseId);
          initialSource =
            profiles.find((p) => p.exerciseId === route.params?.activeSwap?.oldExerciseId) ??
            (oldEx ? buildDefaultProfileForExercise(oldEx) : null);
        }
        if (!initialSource && route.params?.sourceExerciseName) {
          const hint = route.params.sourceExerciseName.toLowerCase();
          initialSource =
            profiles.find((p) => p.name.toLowerCase().includes(hint.split(' ')[0])) ?? null;
        }
        if (!initialSource && profiles.length > 0) {
          initialSource = profiles[0];
        }

        setSourceProfile(initialSource);
        if (initialSource) {
          const compatible = profiles.find(
            (p) => p.id !== initialSource!.id && areProfilesComparable(initialSource!, p, exMap)
          );
          setTargetProfile(compatible ?? null);
        }
      })
      .catch(() => {});
  }, [
    route.params?.sourceProfileId,
    route.params?.sourceExerciseName,
    route.params?.activeSwap?.oldExerciseId,
  ]);

  const sourceExercise = sourceProfile?.exerciseId
    ? exerciseMap.get(sourceProfile.exerciseId) ?? null
    : null;
  const targetExercise = targetProfile?.exerciseId
    ? exerciseMap.get(targetProfile.exerciseId) ?? null
    : null;

  const sourcePattern = useMemo(() => {
    if (!sourceProfile) return null;
    return getProfileMovementPattern(sourceProfile, sourceExercise);
  }, [sourceProfile, sourceExercise]);

  const sourcePrimaryGroup = useMemo(() => {
    if (sourceExercise) return getPrimaryMuscleGroup(sourceExercise);
    return null;
  }, [sourceExercise]);

  const compatibleSavedTargets = useMemo(() => {
    if (!sourceProfile) return [];
    return savedProfiles.filter(
      (p) => p.id !== sourceProfile.id && areProfilesComparable(sourceProfile, p, exerciseMap)
    );
  }, [sourceProfile, savedProfiles, exerciseMap]);

  const sourceLoadKg = Math.max(0.5, parseFloat(loadText.replace(',', '.')) || 0);

  const conversion = useMemo(() => {
    if (!sourceProfile || !targetProfile) return null;
    return compareAndConvertLoad(sourceProfile, sourceLoadKg, targetProfile);
  }, [sourceProfile, targetProfile, sourceLoadKg]);

  const sourceAnalysis10 = useMemo(() => {
    if (!sourceProfile) return null;
    return analyzeForceCurve(sourceProfile, 10, { includeTare: false });
  }, [sourceProfile]);

  const hypertrophyAdvice = useMemo(() => {
    if (!sourceProfile || !targetProfile || !sourceAnalysis10 || !conversion) return null;
    return compareHypertrophyProfiles(
      sourceProfile,
      sourceAnalysis10,
      targetProfile,
      conversion.targetNormalized10,
      fitnessGoal
    );
  }, [sourceProfile, targetProfile, sourceAnalysis10, conversion, fitnessGoal]);

  const handlePickExercise = (ex: Exercise) => {
    const existing = savedProfiles.find((p) => p.exerciseId === ex.id);
    const chosenProfile = existing ?? buildDefaultProfileForExercise(ex);
    if (pickerTarget === 'source') {
      setSourceProfile(chosenProfile);
      // Mantieni il target solo se compatibile con il nuovo pattern motorio
      if (targetProfile && !areProfilesComparable(chosenProfile, targetProfile, exerciseMap)) {
        const nextComp = savedProfiles.find(
          (p) => p.id !== chosenProfile.id && areProfilesComparable(chosenProfile, p, exerciseMap)
        );
        setTargetProfile(nextComp ?? null);
      }
    } else if (pickerTarget === 'target') {
      setTargetProfile(chosenProfile);
    }
    setPickerTarget(null);
  };

  const handleApplySwap = async () => {
    const swap = route.params?.activeSwap;
    if (!swap || !conversion || !targetProfile) return;
    const chosenWeight =
      mode === 'work' ? conversion.equivalentLoadByWorkKg : conversion.equivalentLoadByPeakKg;

    await getServices().workouts.replaceExerciseInSession(
      swap.sessionId,
      swap.oldExerciseId,
      targetProfile.exerciseId ?? targetProfile.id,
      targetProfile.name,
      chosenWeight
    );
    showToast({
      title: 'Esercizio sostituito',
      subtitle: `${targetProfile.name} · ${chosenWeight.toFixed(1)} kg`,
    });
    nav.goBack();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Sorgente */}
        <SurfaceCard style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.stepTitle}>Esercizio di partenza</Text>
            {sourcePattern && sourcePattern !== 'other' ? (
              <View style={styles.patternBadge}>
                <Text style={styles.patternBadgeText}>
                  {getMovementPatternLabelIt(sourcePattern)}
                </Text>
              </View>
            ) : null}
          </View>

          <Pressable onPress={() => setPickerTarget('source')} style={styles.selectorRow}>
            <ExerciseThumbnail exercise={sourceExercise} size={44} shape="circle" />
            <Text style={styles.selectorName} numberOfLines={1}>
              {sourceProfile?.name ?? 'Seleziona esercizio'}
            </Text>
            <ChevronDown size={18} color={colors.textSecondary} />
          </Pressable>

          <View style={styles.weightRow}>
            <Text style={styles.weightLabel}>Carico (kg)</Text>
            <TextInput
              style={styles.weightInput}
              keyboardType="decimal-pad"
              value={loadText}
              onChangeText={setLoadText}
            />
          </View>
        </SurfaceCard>

        <View style={styles.arrowCenter}>
          <View style={styles.arrowCircle}>
            <ArrowLeftRight size={18} color={colors.accent} />
          </View>
        </View>

        {/* Sostituto compatibile */}
        <SurfaceCard style={styles.card}>
          <Text style={styles.stepTitle}>Sostituto compatibile</Text>
          <Pressable onPress={() => setPickerTarget('target')} style={styles.selectorRow}>
            <ExerciseThumbnail exercise={targetExercise} size={44} shape="circle" />
            <Text style={styles.selectorName} numberOfLines={1}>
              {targetProfile?.name ?? 'Scegli esercizio simile'}
            </Text>
            <ChevronDown size={18} color={colors.textSecondary} />
          </Pressable>

          {compatibleSavedTargets.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {compatibleSavedTargets.map((p) => (
                <ChipFilter
                  key={p.id}
                  label={p.name}
                  active={targetProfile?.id === p.id}
                  onPress={() => setTargetProfile(p)}
                  tone="secondary"
                />
              ))}
            </ScrollView>
          ) : null}
        </SurfaceCard>

        {conversion && sourceAnalysis10 ? (
          <>
            <SurfaceCard accented style={styles.card}>
              <Text style={styles.stepTitle} numberOfLines={2}>
                Carico equivalente su {conversion.targetProfile.name}
              </Text>

              <View style={styles.resultRow}>
                <View style={styles.resBox}>
                  <Text style={styles.resLbl}>Per stesso Lavoro (W)</Text>
                  <Text style={[styles.resBig, { color: colors.accent }]}>
                    {conversion.equivalentLoadByWorkKg.toFixed(1)}
                    <Text style={styles.resUnit}> kg</Text>
                  </Text>
                </View>
                <View style={styles.resBox}>
                  <Text style={styles.resLbl}>Per stesso Picco</Text>
                  <Text style={[styles.resBig, { color: colors.secondary }]}>
                    {conversion.equivalentLoadByPeakKg.toFixed(1)}
                    <Text style={styles.resUnit}> kg</Text>
                  </Text>
                </View>
              </View>

              <View style={styles.modeRow}>
                <ChipFilter
                  label="Lavoro (W)"
                  active={mode === 'work'}
                  onPress={() => setMode('work')}
                />
                <ChipFilter
                  label="Picco"
                  active={mode === 'peak'}
                  onPress={() => setMode('peak')}
                  tone="secondary"
                />
                <ChipFilter
                  label="10 kg"
                  active={mode === 'equal10'}
                  onPress={() => setMode('equal10')}
                />
              </View>

              <ForceCurveChart
                primaryPoints={
                  mode === 'equal10' ? sourceAnalysis10.points : conversion.sourceAnalysis.points
                }
                primaryLabel={
                  mode === 'equal10'
                    ? `${conversion.sourceProfile.name} (10 kg)`
                    : `${conversion.sourceProfile.name} (${sourceLoadKg} kg)`
                }
                secondaryPoints={
                  mode === 'equal10'
                    ? conversion.targetNormalized10.points
                    : mode === 'work'
                      ? conversion.targetMatchedWorkAnalysis.points
                      : conversion.targetMatchedPeakAnalysis.points
                }
                secondaryLabel={
                  mode === 'equal10'
                    ? `${conversion.targetProfile.name} (10 kg)`
                    : mode === 'work'
                      ? `Scalata a ${conversion.equivalentLoadByWorkKg.toFixed(1)} kg`
                      : `Scalata a ${conversion.equivalentLoadByPeakKg.toFixed(1)} kg`
                }
                unit="N"
              />

              <View style={styles.biasRow}>
                <View style={[styles.biasPill, styles.biasPillAccent]}>
                  <View style={[styles.pillDot, { backgroundColor: colors.accent }]} />
                  <Text style={[styles.biasPillText, { color: colors.accent }]} numberOfLines={1}>
                    {getProfileCurveAndStretchBadge(conversion.sourceProfile, sourceAnalysis10)}
                  </Text>
                </View>
                <View style={[styles.biasPill, styles.biasPillSecondary]}>
                  <View style={[styles.pillDot, { backgroundColor: colors.secondary }]} />
                  <Text style={[styles.biasPillText, { color: colors.secondary }]} numberOfLines={1}>
                    {getProfileCurveAndStretchBadge(
                      conversion.targetProfile,
                      conversion.targetNormalized10
                    )}
                  </Text>
                </View>
              </View>
            </SurfaceCard>

            {hypertrophyAdvice ? (
              <SurfaceCard style={styles.card}>
                <View style={styles.rowBetween}>
                  <View style={{ gap: 2 }}>
                    <Text style={styles.stepTitle}>Consiglio {getFitnessGoalLabelIt(fitnessGoal)}</Text>
                  </View>
                  <View
                    style={[
                      styles.verdictBadge,
                      hypertrophyAdvice.verdictType === 'alternate'
                        ? styles.verdictAlternate
                        : hypertrophyAdvice.verdictType === 'equivalent'
                          ? styles.verdictNeutral
                          : styles.verdictWinner,
                    ]}
                  >
                    <Text
                      style={[
                        styles.verdictTxt,
                        hypertrophyAdvice.verdictType === 'alternate'
                          ? { color: colors.secondary }
                          : hypertrophyAdvice.verdictType === 'equivalent'
                            ? { color: colors.textSecondary }
                            : { color: colors.accent },
                      ]}
                      numberOfLines={1}
                    >
                      {hypertrophyAdvice.badgeLabel}
                    </Text>
                  </View>
                </View>

                <View style={styles.scoreRow}>
                  <View style={[styles.scoreTile, { borderColor: colors.accentBorder }]}>
                    <Text style={styles.scoreName} numberOfLines={1}>
                      {conversion.sourceProfile.name}
                    </Text>
                    <Text style={[styles.scoreVal, { color: colors.accent }]}>
                      {hypertrophyAdvice.sourceScore.toFixed(1)}
                      <Text style={styles.scoreMax}> / 10</Text>
                    </Text>
                  </View>
                  <View style={[styles.scoreTile, { borderColor: 'rgba(56, 189, 248, 0.32)' }]}>
                    <Text style={styles.scoreName} numberOfLines={1}>
                      {conversion.targetProfile.name}
                    </Text>
                    <Text style={[styles.scoreVal, { color: colors.secondary }]}>
                      {hypertrophyAdvice.targetScore.toFixed(1)}
                      <Text style={styles.scoreMax}> / 10</Text>
                    </Text>
                  </View>
                </View>

                <View style={styles.bulletList}>
                  <View style={styles.bulletRow}>
                    <View style={[styles.bulletDot, { backgroundColor: colors.accent }]} />
                    <Text style={styles.bulletTxt}>
                      <Text style={styles.bulletName}>{conversion.sourceProfile.name}: </Text>
                      {hypertrophyAdvice.sourceStrength}
                    </Text>
                  </View>
                  <View style={styles.bulletRow}>
                    <View style={[styles.bulletDot, { backgroundColor: colors.secondary }]} />
                    <Text style={styles.bulletTxt}>
                      <Text style={styles.bulletName}>{conversion.targetProfile.name}: </Text>
                      {hypertrophyAdvice.targetStrength}
                    </Text>
                  </View>
                </View>
              </SurfaceCard>
            ) : null}

            {route.params?.activeSwap && mode !== 'equal10' ? (
              <TactileButton
                label={`Applica ${(mode === 'work'
                  ? conversion.equivalentLoadByWorkKg
                  : conversion.equivalentLoadByPeakKg
                ).toFixed(1)} kg`}
                icon={<CheckCircle2 size={18} color={colors.onAccent} />}
                onPress={handleApplySwap}
              />
            ) : null}
          </>
        ) : null}
      </ScrollView>

      <ExercisePickerModal
        visible={pickerTarget != null}
        mode={pickerTarget === 'target' ? 'replace' : 'add'}
        title={pickerTarget === 'target' ? 'Sostituisci esercizio' : 'Scegli esercizio'}
        referenceExercise={pickerTarget === 'target' ? sourceExercise : null}
        requiredPattern={pickerTarget === 'target' ? sourcePattern : null}
        requiredPrimaryGroup={pickerTarget === 'target' ? sourcePrimaryGroup : null}
        excludeExerciseId={pickerTarget === 'target' ? sourceProfile?.exerciseId : null}
        onClose={() => setPickerTarget(null)}
        onSelect={handlePickExercise}
        onInspectExercise={(ex) => {
          setPickerTarget(null);
          nav.navigate('ExerciseDetail', { exerciseId: ex.id, exercise: ex });
        }}
      />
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
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  stepTitle: {
    ...typography.section,
  },
  patternBadge: {
    backgroundColor: colors.secondaryMuted,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  patternBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.secondary,
  },
  selectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface2,
    borderRadius: radii.control,
    padding: spacing.sm,
    minHeight: 60,
  },
  selectorName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  chipRow: {
    gap: spacing.sm,
  },
  weightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  weightLabel: {
    fontSize: 14,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  weightInput: {
    width: 108,
    height: 46,
    backgroundColor: colors.surface2,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    color: colors.accent,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  arrowCenter: {
    alignItems: 'center',
    marginVertical: -spacing.sm,
    zIndex: 2,
  },
  arrowCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  resBox: {
    flex: 1,
    backgroundColor: colors.bg,
    borderRadius: radii.inner,
    padding: spacing.md,
    gap: 2,
  },
  resLbl: {
    fontSize: 12,
    color: colors.textMuted,
  },
  resBig: {
    fontSize: 26,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  resUnit: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  modeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  biasRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  biasPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  biasPillAccent: {
    backgroundColor: colors.accentMuted,
    borderColor: colors.accentBorder,
  },
  biasPillSecondary: {
    backgroundColor: colors.secondaryMuted,
    borderColor: 'rgba(56, 189, 248, 0.28)',
  },
  biasPillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  verdictBadge: {
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    maxWidth: '58%',
  },
  verdictAlternate: {
    backgroundColor: colors.secondaryMuted,
  },
  verdictWinner: {
    backgroundColor: colors.accentMuted,
  },
  verdictNeutral: {
    backgroundColor: colors.surface2,
  },
  verdictTxt: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  bulletList: {
    gap: spacing.sm,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  bulletDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 6,
  },
  bulletTxt: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.textSecondary,
  },
  bulletName: {
    fontWeight: '700',
    color: colors.textPrimary,
  },
  scoreRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  scoreTile: {
    flex: 1,
    backgroundColor: colors.bg,
    borderRadius: radii.inner,
    borderWidth: 1,
    padding: spacing.sm + 2,
    gap: 2,
  },
  scoreName: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  scoreVal: {
    fontSize: 20,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  scoreMax: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.textMuted,
  },
});
