import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { ArrowLeftRight, CheckCircle2 } from 'lucide-react-native';
import { getServices } from '../services';
import { compareAndConvertLoad } from '../services/biomechanics/biomechanicsEngine';
import type { BiomechanicsProfile } from '../types/models';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { ChipFilter } from '../components/ui/ChipFilter';
import { MonoLabel } from '../components/ui/MonoLabel';
import { ForceCurveChart } from '../components/charts/ForceCurveChart';
import type { RootStackParamList } from '../navigation/types';

type RouteT = RouteProp<RootStackParamList, 'LoadConverter'>;

export function LoadConverterScreen() {
  const route = useRoute<RouteT>();
  const nav = useNavigation();

  const [profiles, setProfiles] = useState<BiomechanicsProfile[]>([]);
  const [sourceId, setSourceId] = useState<string>('');
  const [targetId, setTargetId] = useState<string>('');
  const [loadText, setLoadText] = useState(
    String(route.params?.sourceWeightKg ?? route.params?.activeSwap?.currentWeightKg ?? 60)
  );
  const [mode, setMode] = useState<'work' | 'peak'>('work');

  useEffect(() => {
    getServices()
      .biomechanics.listProfiles()
      .then((list) => {
        setProfiles(list);
        if (list.length === 0) return;

        let initialSource = list[0];
        if (route.params?.sourceProfileId) {
          initialSource = list.find((p) => p.id === route.params?.sourceProfileId) ?? list[0];
        } else if (route.params?.sourceExerciseName) {
          const hint = route.params.sourceExerciseName.toLowerCase();
          initialSource =
            list.find(
              (p) =>
                hint.includes(p.exerciseName.toLowerCase().split(' ')[0]) ||
                p.name.toLowerCase().includes(hint.split(' ')[0])
            ) ?? list[0];
        }
        setSourceId(initialSource.id);
        const other = list.find((p) => p.id !== initialSource.id) ?? list[0];
        setTargetId(other.id);
      })
      .catch(() => {});
  }, [route.params?.sourceProfileId, route.params?.sourceExerciseName]);

  const sourceProfile = useMemo(
    () => profiles.find((p) => p.id === sourceId) ?? null,
    [profiles, sourceId]
  );
  const targetProfile = useMemo(
    () => profiles.find((p) => p.id === targetId) ?? null,
    [profiles, targetId]
  );
  const sourceLoadKg = Math.max(0.5, parseFloat(loadText.replace(',', '.')) || 0);

  const conversion = useMemo(() => {
    if (!sourceProfile || !targetProfile) return null;
    return compareAndConvertLoad(sourceProfile, sourceLoadKg, targetProfile);
  }, [sourceProfile, targetProfile, sourceLoadKg]);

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
      `Inserito ${targetProfile.name} con carico iniziale ${chosenWeight.toFixed(1)} kg.`
    );
    nav.goBack();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {route.params?.activeSwap ? (
          <View style={styles.swapBanner}>
            <MonoLabel color={colors.secondary}>SOSTITUZIONE RAPIDA IN SESSIONE</MonoLabel>
            <Text style={styles.swapBannerText}>
              Sostituisci <Text style={{ fontWeight: '700' }}>{route.params.activeSwap.oldExerciseName}</Text> con un macchinario libero equivalente.
            </Text>
          </View>
        ) : null}

        <SurfaceCard style={styles.card}>
          <MonoLabel color={colors.accent}>1 · ESERCIZIO OCCUPATO / SORGENTE</MonoLabel>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {profiles.map((p) => (
              <ChipFilter
                key={p.id}
                label={p.name}
                active={sourceId === p.id}
                onPress={() => setSourceId(p.id)}
              />
            ))}
          </ScrollView>

          <View style={styles.weightRow}>
            <Text style={styles.weightLabel}>Carico abituale (kg)</Text>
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

        <SurfaceCard style={styles.card}>
          <MonoLabel color={colors.secondary}>2 · SOSTITUTO EQUIVALENTE</MonoLabel>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {profiles.map((p) => (
              <ChipFilter
                key={p.id}
                label={p.name}
                active={targetId === p.id}
                onPress={() => setTargetId(p.id)}
                tone="secondary"
              />
            ))}
          </ScrollView>
        </SurfaceCard>

        {conversion ? (
          <>
            <SurfaceCard accented style={styles.card}>
              <MonoLabel color={colors.accent}>CARICO EQUIVALENTE CONSIGLIATO</MonoLabel>
              <View style={styles.resultRow}>
                <View style={styles.resBox}>
                  <MonoLabel>PER LAVORO (W)</MonoLabel>
                  <Text style={[styles.resBig, { color: colors.accent }]}>
                    {conversion.equivalentLoadByWorkKg.toFixed(1)}
                    <Text style={styles.resUnit}> kg</Text>
                  </Text>
                  <Text style={styles.resSub}>
                    {conversion.targetMatchedWorkAnalysis.workPerRepJ.toFixed(0)} J / rep
                  </Text>
                </View>
                <View style={styles.resBox}>
                  <MonoLabel>PER PICCO (F_max)</MonoLabel>
                  <Text style={[styles.resBig, { color: colors.secondary }]}>
                    {conversion.equivalentLoadByPeakKg.toFixed(1)}
                    <Text style={styles.resUnit}> kg</Text>
                  </Text>
                  <Text style={styles.resSub}>
                    {conversion.targetMatchedPeakAnalysis.peakForceN.toFixed(0)} N picco
                  </Text>
                </View>
              </View>

              <View style={styles.practicalPill}>
                <Text style={styles.practicalText}>
                  Pratico (dischi palestra): <Text style={styles.boldAccent}>{conversion.recommendedRounded25Kg.toFixed(1)} kg</Text>
                </Text>
              </View>

              <View style={styles.modeRow}>
                <ChipFilter
                  label="Sovrapponi per Lavoro (W)"
                  active={mode === 'work'}
                  onPress={() => setMode('work')}
                />
                <ChipFilter
                  label="Sovrapponi per Picco"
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

              <Text style={styles.diffNote}>{conversion.profileDifferenceNote}</Text>
            </SurfaceCard>

            {route.params?.activeSwap ? (
              <TactileButton
                label={`Applica ${conversion.targetProfile.name} (${(mode === 'work'
                  ? conversion.equivalentLoadByWorkKg
                  : conversion.equivalentLoadByPeakKg
                ).toFixed(1)} kg)`}
                icon={<CheckCircle2 size={18} color={colors.onAccent} />}
                onPress={handleApplySwap}
              />
            ) : null}
          </>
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
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxxl,
  },
  swapBanner: {
    backgroundColor: colors.secondaryMuted,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.secondaryBorder,
    padding: spacing.md,
    gap: 4,
  },
  swapBannerText: {
    fontSize: 13,
    color: colors.textPrimary,
  },
  card: {
    gap: spacing.md,
  },
  chipRow: {
    gap: spacing.sm,
  },
  weightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  weightLabel: {
    ...typography.bodyMedium,
    color: colors.textSecondary,
  },
  weightInput: {
    width: 110,
    height: 48,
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
    width: 38,
    height: 38,
    borderRadius: 19,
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
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 4,
  },
  resBig: {
    fontSize: 28,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  resUnit: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  resSub: {
    fontSize: 12,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  practicalPill: {
    backgroundColor: colors.surface2,
    borderRadius: radii.inner,
    padding: spacing.md,
    alignItems: 'center',
  },
  practicalText: {
    fontSize: 13,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  boldAccent: {
    color: colors.accent,
    fontWeight: '700',
  },
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  diffNote: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 19,
    backgroundColor: colors.bg,
    borderRadius: radii.inner,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
