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
import Slider from '@react-native-community/slider';
import { ArrowLeftRight, Save, ScanLine } from 'lucide-react-native';
import { getServices } from '../services';
import {
  analyzeForceCurve,
  getCurveShapeLabel,
  getForceProfileBias,
  getForceProfileBiasLabel,
} from '../services/biomechanics/biomechanicsEngine';
import type { BiomechanicsProfile, ResistanceType } from '../types/models';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { ChipFilter } from '../components/ui/ChipFilter';
import { MonoLabel } from '../components/ui/MonoLabel';
import { ForceCurveChart } from '../components/charts/ForceCurveChart';
import { LeverSchematicSvg } from '../components/charts/LeverSchematicSvg';
import { useToast } from '../components/ui/Toast';
import type { RootStackParamList } from '../navigation/types';

type RouteT = RouteProp<RootStackParamList, 'BiomechanicsLab'>;
type NavT = NativeStackNavigationProp<RootStackParamList>;

const RESISTANCE_OPTIONS: Array<{ type: ResistanceType; label: string }> = [
  { type: 'plate_loaded_lever', label: 'Leva Perno' },
  { type: 'variable_cam', label: 'Camma Var.' },
  { type: 'cable_pulley', label: 'Cavo / Carr.' },
  { type: 'free_weight_tbar', label: 'T-Bar / Libero' },
];

export function BiomechanicsLabScreen() {
  const route = useRoute<RouteT>();
  const nav = useNavigation<NavT>();
  const { showToast } = useToast();

  const [profileId, setProfileId] = useState<string | undefined>(route.params?.profileId);
  const [name, setName] = useState(
    route.params?.scannedDraft?.machineName ||
      (route.params?.exerciseName ? `${route.params.exerciseName} (Profilo)` : 'Nuovo Macchinario')
  );
  const [gymLabel, setGymLabel] = useState('');
  const [exerciseId, setExerciseId] = useState<string | null>(
    route.params?.scannedDraft?.matchedExerciseId ?? route.params?.exerciseId ?? null
  );
  const [exerciseName, setExerciseName] = useState(
    route.params?.scannedDraft?.matchedExerciseName ?? route.params?.exerciseName ?? 'Custom'
  );
  const [resistanceType, setResistanceType] = useState<ResistanceType>(
    route.params?.scannedDraft?.resistanceType ?? 'plate_loaded_lever'
  );
  const [loadArmM, setLoadArmM] = useState(route.params?.scannedDraft?.loadArmM ?? 0.42);
  const [effortArmM, setEffortArmM] = useState(route.params?.scannedDraft?.effortArmM ?? 0.56);
  const [startAngleDeg, setStartAngleDeg] = useState(
    route.params?.scannedDraft?.startAngleDeg ?? -20
  );
  const [endAngleDeg, setEndAngleDeg] = useState(route.params?.scannedDraft?.endAngleDeg ?? 44);
  const [loadOffsetDeg, setLoadOffsetDeg] = useState(
    route.params?.scannedDraft?.loadOffsetDeg ?? 15
  );
  const [armTareKg, setArmTareKg] = useState(route.params?.scannedDraft?.armTareKg ?? 6);
  const [pulleyRatio, setPulleyRatio] = useState<1 | 2>(
    route.params?.scannedDraft?.pulleyRatio ?? 1
  );
  const [camCurveFactor, setCamCurveFactor] = useState(
    route.params?.scannedDraft?.camCurveFactor ?? 0.15
  );
  const [concentricTimeSec, setConcentricTimeSec] = useState(1.5);
  const [defaultReps, setDefaultReps] = useState(10);
  const [notes, setNotes] = useState(route.params?.scannedDraft?.reasoning ?? '');
  const [unit, setUnit] = useState<'N' | 'kg-eq'>('N');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!route.params?.profileId) return;
    getServices()
      .biomechanics.getProfileById(route.params.profileId)
      .then((p) => {
        if (!p) return;
        setProfileId(p.id);
        setName(p.name);
        setGymLabel(p.gymLabel);
        setExerciseId(p.exerciseId);
        setExerciseName(p.exerciseName);
        setResistanceType(p.resistanceType);
        setLoadArmM(p.loadArmM);
        setEffortArmM(p.effortArmM);
        setStartAngleDeg(p.startAngleDeg);
        setEndAngleDeg(p.endAngleDeg);
        setLoadOffsetDeg(p.loadOffsetDeg);
        setArmTareKg(p.armTareKg);
        setPulleyRatio(p.pulleyRatio);
        setCamCurveFactor(p.camCurveFactor);
        setConcentricTimeSec(p.concentricTimeSec);
        setDefaultReps(p.defaultReps);
        setNotes(p.notes);
      })
      .catch(() => {});
  }, [route.params?.profileId]);

  const draftProfile = useMemo<BiomechanicsProfile>(
    () => ({
      id: profileId ?? 'draft',
      name,
      exerciseId,
      exerciseName,
      gymLabel,
      resistanceType,
      loadArmM,
      effortArmM,
      startAngleDeg,
      endAngleDeg,
      loadOffsetDeg,
      armTareKg,
      pulleyRatio,
      camCurveFactor,
      concentricTimeSec,
      defaultReps,
      notes,
      imageUri: route.params?.imageUri ?? null,
      createdAt: new Date().toISOString(),
    }),
    [
      profileId,
      name,
      exerciseId,
      exerciseName,
      gymLabel,
      resistanceType,
      loadArmM,
      effortArmM,
      startAngleDeg,
      endAngleDeg,
      loadOffsetDeg,
      armTareKg,
      pulleyRatio,
      camCurveFactor,
      concentricTimeSec,
      defaultReps,
      notes,
      route.params?.imageUri,
    ]
  );

  // Curva normalizzata rigorosamente per 10 kg nominali
  const analysis = useMemo(
    () =>
      analyzeForceCurve(draftProfile, 10, {
        includeTare: false,
        concentricTimeSec,
        reps: defaultReps,
      }),
    [draftProfile, concentricTimeSec, defaultReps]
  );

  const handleSave = async () => {
    if (!name.trim()) {
      showToast({ title: 'Nome richiesto', subtitle: 'Inserisci il nome del macchinario.', type: 'warning' });
      return;
    }
    setSaving(true);
    try {
      const saved = await getServices().biomechanics.saveProfile({
        id: profileId,
        name: name.trim(),
        exerciseId,
        exerciseName,
        gymLabel: gymLabel.trim() || 'Palestra personale',
        resistanceType,
        loadArmM,
        effortArmM,
        startAngleDeg,
        endAngleDeg,
        loadOffsetDeg,
        armTareKg,
        pulleyRatio,
        camCurveFactor,
        concentricTimeSec,
        defaultReps,
        notes,
        imageUri: route.params?.imageUri ?? null,
      });
      setProfileId(saved.id);
      showToast({ title: 'Profilo salvato', subtitle: saved.name });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {route.params?.scannedDraft ? (
          <View style={styles.aiBanner}>
            <MonoLabel color={colors.accent}>
              {route.params.scannedDraft.isSimulation ? 'SIMULAZIONE AI LOCALE' : 'STIMA AI VISION'} · CONF.{' '}
              {route.params.scannedDraft.confidence}%
            </MonoLabel>
            <Text style={styles.aiBannerText}>{route.params.scannedDraft.reasoning}</Text>
          </View>
        ) : null}

        {/* Nome e Palestra */}
        <SurfaceCard style={styles.card}>
          <View style={styles.field}>
            <MonoLabel>NOME PROFILO / MACCHINARIO</MonoLabel>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Es. Row macchinario palestra X"
              placeholderTextColor={colors.textMuted}
            />
          </View>
          <View style={styles.field}>
            <MonoLabel>ETICHETTA PALESTRA (OPZ.)</MonoLabel>
            <TextInput
              style={styles.input}
              value={gymLabel}
              onChangeText={setGymLabel}
              placeholder="Es. FitActive Centro"
              placeholderTextColor={colors.textMuted}
            />
          </View>
          <TactileButton
            label="Ristima geometria con Scanner AI"
            variant="surface"
            compact
            icon={<ScanLine size={15} color={colors.accent} />}
            onPress={() => nav.navigate('MachineScanner')}
          />
        </SurfaceCard>

        {/* Curva di Forza normalizzata per 10 kg */}
        <SurfaceCard style={styles.card}>
          <View style={styles.chartHeader}>
            <View style={{ flex: 1, gap: 2 }}>
              <MonoLabel color={colors.accent}>NORMALIZZATA PER 10 KG</MonoLabel>
              <Text style={styles.cardTitle}>Curva di Forza F(θ)</Text>
              <Text style={styles.shapeNote}>{getCurveShapeLabel(analysis.shape)}</Text>
            </View>
            <View style={styles.unitToggle}>
              <Pressable
                onPress={() => setUnit('N')}
                style={[styles.unitBtn, unit === 'N' && styles.unitBtnActive]}
              >
                <Text style={[styles.unitText, unit === 'N' && styles.unitTextActive]}>N</Text>
              </Pressable>
              <Pressable
                onPress={() => setUnit('kg-eq')}
                style={[styles.unitBtn, unit === 'kg-eq' && styles.unitBtnActive]}
              >
                <Text style={[styles.unitText, unit === 'kg-eq' && styles.unitTextActive]}>kg-eq</Text>
              </Pressable>
            </View>
          </View>

          <ForceCurveChart
            primaryPoints={analysis.points}
            primaryLabel="F(θ) per 10 kg nominali"
            unit={unit}
          />

          <View style={styles.biasBadgeRow}>
            <View style={styles.biasBadge}>
              <Text style={styles.biasBadgeText}>
                {getForceProfileBiasLabel(getForceProfileBias(analysis))}
              </Text>
            </View>
          </View>

          {/* Telemetria meccanica */}
          <View style={styles.telemetryGrid}>
            <View style={styles.teleTile}>
              <MonoLabel>FORZA MEDIA</MonoLabel>
              <Text style={styles.teleVal}>
                {unit === 'N' ? `${analysis.avgForceN.toFixed(1)} N` : `${analysis.avgForceKgEq.toFixed(2)} kg`}
              </Text>
            </View>
            <View style={styles.teleTile}>
              <MonoLabel>PICCO MAX</MonoLabel>
              <Text style={[styles.teleVal, { color: colors.accent }]}>
                {unit === 'N' ? `${analysis.peakForceN.toFixed(1)} N` : `${analysis.peakForceKgEq.toFixed(2)} kg`}
              </Text>
            </View>
            <View style={styles.teleTile}>
              <MonoLabel>MINIMO</MonoLabel>
              <Text style={styles.teleVal}>
                {unit === 'N' ? `${analysis.minForceN.toFixed(1)} N` : `${analysis.minForceKgEq.toFixed(2)} kg`}
              </Text>
            </View>
            <View style={styles.teleTile}>
              <MonoLabel>LAVORO / REP (W)</MonoLabel>
              <Text style={[styles.teleVal, { color: colors.accent }]}>{analysis.workPerRepJ.toFixed(1)} J</Text>
            </View>
            <View style={styles.teleTile}>
              <MonoLabel>POTENZA MEDIA</MonoLabel>
              <Text style={[styles.teleVal, { color: colors.secondary }]}>{analysis.avgPowerW.toFixed(1)} W</Text>
            </View>
            <View style={styles.teleTile}>
              <MonoLabel>POTENZA PICCO</MonoLabel>
              <Text style={[styles.teleVal, { color: colors.secondary }]}>{analysis.peakPowerW.toFixed(1)} W</Text>
            </View>
          </View>

          <View style={styles.energyBar}>
            <Text style={styles.energyLabel}>
              Energia serie stimata ({defaultReps} rep · {concentricTimeSec.toFixed(1)}s conc.):
            </Text>
            <Text style={styles.energyVal}>
              {analysis.totalSetEnergyJ >= 1000
                ? `${(analysis.totalSetEnergyJ / 1000).toFixed(2)} kJ`
                : `${Math.round(analysis.totalSetEnergyJ)} J`}
            </Text>
          </View>
        </SurfaceCard>

        {/* Geometria Leva & Slider manuali */}
        <SurfaceCard style={styles.card}>
          <Text style={styles.cardTitle}>Geometria & Tipo Resistenza</Text>

          <LeverSchematicSvg
            resistanceType={resistanceType}
            loadArmM={loadArmM}
            effortArmM={effortArmM}
            startAngleDeg={startAngleDeg}
            endAngleDeg={endAngleDeg}
            pulleyRatio={pulleyRatio}
          />

          <View style={styles.chipWrap}>
            {RESISTANCE_OPTIONS.map((opt) => (
              <ChipFilter
                key={opt.type}
                label={opt.label}
                active={resistanceType === opt.type}
                onPress={() => setResistanceType(opt.type)}
              />
            ))}
          </View>

          {resistanceType === 'cable_pulley' ? (
            <View style={styles.chipWrap}>
              <MonoLabel style={{ alignSelf: 'center', marginRight: 6 }}>RAPPORTO CAVO</MonoLabel>
              <ChipFilter
                label="1:1 Diretto"
                active={pulleyRatio === 1}
                onPress={() => setPulleyRatio(1)}
                tone="secondary"
              />
              <ChipFilter
                label="1:2 Sdoppiato"
                active={pulleyRatio === 2}
                onPress={() => setPulleyRatio(2)}
                tone="secondary"
              />
            </View>
          ) : null}

          <SliderRow
            label="Braccio di carico (L_load)"
            valueLabel={`${loadArmM.toFixed(2)} m`}
            value={loadArmM}
            min={0.15}
            max={1.6}
            step={0.01}
            onChange={setLoadArmM}
          />
          <SliderRow
            label="Braccio impugnatura (L_effort)"
            valueLabel={`${effortArmM.toFixed(2)} m`}
            value={effortArmM}
            min={0.2}
            max={1.8}
            step={0.01}
            onChange={setEffortArmM}
          />
          <SliderRow
            label="Angolo iniziale (θ0)"
            valueLabel={`${Math.round(startAngleDeg)}°`}
            value={startAngleDeg}
            min={-60}
            max={50}
            step={1}
            onChange={setStartAngleDeg}
          />
          <SliderRow
            label="Angolo finale (θ1)"
            valueLabel={`${Math.round(endAngleDeg)}°`}
            value={endAngleDeg}
            min={-50}
            max={75}
            step={1}
            onChange={setEndAngleDeg}
          />
          <SliderRow
            label="Tara braccio meccanico"
            valueLabel={`${armTareKg.toFixed(1)} kg`}
            value={armTareKg}
            min={0}
            max={25}
            step={0.5}
            onChange={setArmTareKg}
          />
          {resistanceType === 'variable_cam' ? (
            <SliderRow
              label="Modulazione camma"
              valueLabel={`${camCurveFactor >= 0 ? '+' : ''}${Math.round(camCurveFactor * 100)}%`}
              value={camCurveFactor}
              min={-0.35}
              max={0.35}
              step={0.01}
              onChange={setCamCurveFactor}
            />
          ) : (
            <SliderRow
              label="Offset angolo carico"
              valueLabel={`${Math.round(loadOffsetDeg)}°`}
              value={loadOffsetDeg}
              min={-45}
              max={45}
              step={1}
              onChange={setLoadOffsetDeg}
            />
          )}
          <SliderRow
            label="Tempo concentrico (default 1.5s)"
            valueLabel={`${concentricTimeSec.toFixed(1)} s`}
            value={concentricTimeSec}
            min={0.6}
            max={4.0}
            step={0.1}
            onChange={setConcentricTimeSec}
          />
          <SliderRow
            label="Ripetizioni per energia serie"
            valueLabel={`${Math.round(defaultReps)} rep`}
            value={defaultReps}
            min={1}
            max={25}
            step={1}
            onChange={(v) => setDefaultReps(Math.round(v))}
          />
        </SurfaceCard>

        <View style={styles.actionsCol}>
          <TactileButton
            label="Salva Profilo Biomeccanico"
            onPress={handleSave}
            loading={saving}
            icon={<Save size={17} color={colors.onAccent} />}
          />
          {profileId ? (
            <TactileButton
              label="Usa nel Convertitore di Carico"
              variant="surface"
              icon={<ArrowLeftRight size={17} color={colors.secondary} />}
              onPress={() => nav.navigate('LoadConverter', { sourceProfileId: profileId })}
            />
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function SliderRow({
  label,
  valueLabel,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  valueLabel: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
}) {
  return (
    <View style={styles.sliderRow}>
      <View style={styles.sliderHeader}>
        <Text style={styles.sliderLabel}>{label}</Text>
        <Text style={styles.sliderVal}>{valueLabel}</Text>
      </View>
      <Slider
        minimumValue={min}
        maximumValue={max}
        step={step}
        value={value}
        onValueChange={onChange}
        minimumTrackTintColor={colors.accent}
        maximumTrackTintColor={colors.surface3}
        thumbTintColor={colors.accent}
      />
    </View>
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
  aiBanner: {
    backgroundColor: colors.accentMuted,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    padding: spacing.md,
    gap: 4,
  },
  aiBannerText: {
    fontSize: 13,
    color: colors.textPrimary,
    lineHeight: 19,
  },
  card: {
    gap: spacing.md,
  },
  cardTitle: {
    ...typography.section,
    fontSize: 17,
  },
  shapeNote: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  field: {
    gap: spacing.xs,
  },
  input: {
    backgroundColor: colors.surface2,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    color: colors.textPrimary,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    fontSize: 15,
  },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  unitToggle: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 2,
  },
  unitBtn: {
    paddingHorizontal: 10,
    minHeight: 32,
    borderRadius: 6,
    justifyContent: 'center',
  },
  unitBtnActive: {
    backgroundColor: colors.surface3,
  },
  unitText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
  },
  unitTextActive: {
    color: colors.accent,
  },
  biasBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  biasBadge: {
    backgroundColor: colors.secondaryMuted,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.28)',
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  biasBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.secondary,
  },
  telemetryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  teleTile: {
    width: '31.5%',
    backgroundColor: colors.bg,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm + 2,
    gap: 2,
  },
  teleVal: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  energyBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface2,
    borderRadius: radii.inner,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    gap: spacing.sm,
  },
  energyLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    flex: 1,
  },
  energyVal: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.accent,
    fontVariant: ['tabular-nums'],
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  sliderRow: {
    gap: 2,
  },
  sliderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sliderLabel: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  sliderVal: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  actionsCol: {
    gap: spacing.sm,
  },
});
