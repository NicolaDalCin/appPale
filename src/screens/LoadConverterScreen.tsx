import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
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
  compareAndConvertLoad,
  getForceProfileBias,
  getForceProfileBiasLabel,
} from '../services/biomechanics/biomechanicsEngine';
import type { BiomechanicsProfile, Exercise } from '../types/models';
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
import type { RootStackParamList } from '../navigation/types';

type RouteT = RouteProp<RootStackParamList, 'LoadConverter'>;
type NavT = NativeStackNavigationProp<RootStackParamList>;

export function LoadConverterScreen() {
  const route = useRoute<RouteT>();
  const nav = useNavigation<NavT>();

  const [savedProfiles, setSavedProfiles] = useState<BiomechanicsProfile[]>([]);
  const [exerciseMap, setExerciseMap] = useState<Map<string, Exercise>>(new Map());
  const [sourceProfile, setSourceProfile] = useState<BiomechanicsProfile | null>(null);
  const [targetProfile, setTargetProfile] = useState<BiomechanicsProfile | null>(null);
  const [loadText, setLoadText] = useState(
    String(route.params?.sourceWeightKg ?? route.params?.activeSwap?.currentWeightKg ?? 60)
  );
  const [mode, setMode] = useState<'work' | 'peak'>('work');

  const [pickerTarget, setPickerTarget] = useState<'source' | 'target' | null>(null);

  useEffect(() => {
    const svc = getServices();
    Promise.all([svc.biomechanics.listProfiles(), svc.exercises.search({ limit: 1200 })])
      .then(([profiles, catalog]) => {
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
    Alert.alert(
      'Esercizio sostituito',
      `${targetProfile.name} · ${chosenWeight.toFixed(1)} kg`
    );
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

        {conversion ? (
          <>
            <SurfaceCard accented style={styles.card}>
              <View style={styles.resultRow}>
                <View style={styles.resBox}>
                  <Text style={styles.resLbl}>Lavoro (W)</Text>
                  <Text style={[styles.resBig, { color: colors.accent }]}>
                    {conversion.equivalentLoadByWorkKg.toFixed(1)}
                    <Text style={styles.resUnit}> kg</Text>
                  </Text>
                </View>
                <View style={styles.resBox}>
                  <Text style={styles.resLbl}>Picco (F_max)</Text>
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
              </View>

              <ForceCurveChart
                primaryPoints={conversion.sourceAnalysis.points}
                primaryLabel={`${conversion.sourceProfile.name} (${sourceLoadKg} kg)`}
                secondaryPoints={
                  mode === 'work'
                    ? conversion.targetMatchedWorkAnalysis.points
                    : conversion.targetMatchedPeakAnalysis.points
                }
                secondaryLabel={`${conversion.targetProfile.name} (${(mode === 'work'
                  ? conversion.equivalentLoadByWorkKg
                  : conversion.equivalentLoadByPeakKg
                ).toFixed(1)} kg)`}
                unit="N"
              />

              <View style={styles.biasRow}>
                <View style={[styles.biasPill, styles.biasPillAccent]}>
                  <Text style={[styles.biasPillText, { color: colors.accent }]} numberOfLines={1}>
                    {getForceProfileBiasLabel(getForceProfileBias(conversion.sourceAnalysis))}
                  </Text>
                </View>
                <View style={[styles.biasPill, styles.biasPillSecondary]}>
                  <Text style={[styles.biasPillText, { color: colors.secondary }]} numberOfLines={1}>
                    {getForceProfileBiasLabel(getForceProfileBias(conversion.targetNormalized10))}
                  </Text>
                </View>
              </View>
            </SurfaceCard>

            {route.params?.activeSwap ? (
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
    borderRadius: radii.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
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
});
