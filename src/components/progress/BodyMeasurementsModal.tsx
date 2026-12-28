import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import type { BiologicalSex, BodyMetric } from '../../types/models';
import { estimateBodyComposition } from '../../utils/bodyComposition';
import { isValidDateString, toLocalDateString } from '../../utils/exifDate';
import { colors, radii, spacing, typography } from '../../theme/tokens';
import { TactileButton } from '../ui/TactileButton';
import { useToast } from '../ui/Toast';

interface BodyMeasurementsModalProps {
  visible: boolean;
  date: string;
  existing?: BodyMetric | null;
  sex: BiologicalSex;
  heightCm: number | null;
  onSave: (payload: Omit<BodyMetric, 'id'>) => Promise<void>;
  onClose: () => void;
}

function parseOpt(txt: string): number | null {
  const n = parseFloat(txt.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : null;
}

export function BodyMeasurementsModal({
  visible,
  date,
  existing,
  sex,
  heightCm,
  onSave,
  onClose,
}: BodyMeasurementsModalProps) {
  const { showToast } = useToast();
  const [recordedAt, setRecordedAt] = useState(date);
  const [weight, setWeight] = useState('');
  const [waist, setWaist] = useState('');
  const [neck, setNeck] = useState('');
  const [hips, setHips] = useState('');
  const [chest, setChest] = useState('');
  const [shoulders, setShoulders] = useState('');
  const [arm, setArm] = useState('');
  const [thigh, setThigh] = useState('');
  const [calf, setCalf] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setRecordedAt(existing?.recordedAt ?? date ?? toLocalDateString());
    setWeight(existing?.weightKg != null ? String(existing.weightKg) : '');
    setWaist(existing?.waistCm != null ? String(existing.waistCm) : '');
    setNeck(existing?.neckCm != null ? String(existing.neckCm) : '');
    setHips(existing?.hipsCm != null ? String(existing.hipsCm) : '');
    setChest(existing?.chestCm != null ? String(existing.chestCm) : '');
    setShoulders(existing?.shouldersCm != null ? String(existing.shouldersCm) : '');
    setArm(existing?.armCm != null ? String(existing.armCm) : '');
    setThigh(existing?.thighCm != null ? String(existing.thighCm) : '');
    setCalf(existing?.calfCm != null ? String(existing.calfCm) : '');
    setNote(existing?.note ?? '');
  }, [visible, date, existing]);

  const previewComp = useMemo(
    () =>
      estimateBodyComposition({
        sex,
        heightCm,
        weightKg: parseOpt(weight),
        neckCm: parseOpt(neck),
        waistCm: parseOpt(waist),
        hipsCm: parseOpt(hips),
      }),
    [sex, heightCm, weight, neck, waist, hips]
  );

  const handleSave = async () => {
    const safeDate = isValidDateString(recordedAt) ? recordedAt : toLocalDateString();
    const payload: Omit<BodyMetric, 'id'> = {
      recordedAt: safeDate,
      weightKg: parseOpt(weight),
      waistCm: parseOpt(waist),
      neckCm: parseOpt(neck),
      hipsCm: parseOpt(hips),
      chestCm: parseOpt(chest),
      shouldersCm: parseOpt(shoulders),
      armCm: parseOpt(arm),
      thighCm: parseOpt(thigh),
      calfCm: parseOpt(calf),
      note: note.trim(),
    };
    const hasAny =
      payload.weightKg != null ||
      payload.waistCm != null ||
      payload.neckCm != null ||
      payload.hipsCm != null ||
      payload.chestCm != null ||
      payload.shouldersCm != null ||
      payload.armCm != null ||
      payload.thighCm != null ||
      payload.calfCm != null;
    if (!hasAny) {
      showToast({
        title: 'Inserisci almeno un valore',
        type: 'warning',
      });
      return;
    }

    setSaving(true);
    try {
      await onSave(payload);
      showToast({ title: 'Misure salvate', subtitle: `Sincronizzate per il ${safeDate}` });
      onClose();
    } catch (e) {
      showToast({
        title: 'Errore salvataggio',
        subtitle: e instanceof Error ? e.message : undefined,
        type: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <Text style={styles.title}>Peso e Misure</Text>
          <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
            <X size={20} color={colors.textPrimary} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Field label="Data (AAAA-MM-GG)" value={recordedAt} onChangeText={setRecordedAt} />

          <View style={styles.twoCol}>
            <Field label="Peso (kg)" value={weight} onChangeText={setWeight} decimal placeholder="76.5" flex />
            <Field label="Vita (cm)" value={waist} onChangeText={setWaist} decimal placeholder="80" flex />
          </View>
          <View style={styles.twoCol}>
            <Field label="Collo (cm)" value={neck} onChangeText={setNeck} decimal placeholder="38" flex />
            <Field
              label={sex === 'female' ? 'Fianchi (cm) *' : 'Fianchi (cm)'}
              value={hips}
              onChangeText={setHips}
              decimal
              placeholder="94"
              flex
            />
          </View>
          <View style={styles.twoCol}>
            <Field label="Petto (cm)" value={chest} onChangeText={setChest} decimal flex />
            <Field label="Spalle (cm)" value={shoulders} onChangeText={setShoulders} decimal flex />
          </View>
          <View style={styles.twoCol}>
            <Field label="Bicipite (cm)" value={arm} onChangeText={setArm} decimal flex />
            <Field label="Coscia (cm)" value={thigh} onChangeText={setThigh} decimal flex />
          </View>
          <Field label="Polpaccio (cm)" value={calf} onChangeText={setCalf} decimal />
          <Field label="Note" value={note} onChangeText={setNote} placeholder="Es. A digiuno al mattino" />

          {previewComp ? (
            <View style={styles.compCard}>
              <Text style={styles.compTitle}>Stima U.S. Navy</Text>
              <View style={styles.compGrid}>
                <View style={styles.compItem}>
                  <Text style={styles.compLbl}>Grasso (BF%)</Text>
                  <Text style={[styles.compVal, { color: colors.secondary }]}>
                    {previewComp.bfPct}%
                    {previewComp.fatMassKg != null ? ` (${previewComp.fatMassKg}kg)` : ''}
                  </Text>
                </View>
                <View style={styles.compItem}>
                  <Text style={styles.compLbl}>Massa magra</Text>
                  <Text style={[styles.compVal, { color: colors.accent }]}>
                    {previewComp.leanMassKg != null
                      ? `${previewComp.leanMassKg} kg (${previewComp.leanMassPct}%)`
                      : `${previewComp.leanMassPct}%`}
                  </Text>
                </View>
                {previewComp.ffmi != null ? (
                  <View style={styles.compItem}>
                    <Text style={styles.compLbl}>FFMI</Text>
                    <Text style={styles.compVal}>{previewComp.ffmi}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          ) : (
            <Text style={styles.hint}>
              Inserisci Altezza (nel Profilo), Collo e Vita{sex === 'female' ? ' e Fianchi' : ''} per stimare BF% e massa magra.
            </Text>
          )}

          <TactileButton label="Salva misure" loading={saving} onPress={handleSave} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  decimal,
  flex,
}: {
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  decimal?: boolean;
  flex?: boolean;
}) {
  return (
    <View style={[styles.field, flex && { flex: 1 }]}>
      <Text style={styles.lbl}>{label}</Text>
      <TextInput
        style={[styles.input, decimal && typography.tabular]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        keyboardType={decimal ? 'decimal-pad' : 'default'}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  title: {
    ...typography.title,
    fontSize: 22,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.control,
    backgroundColor: colors.surface1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    gap: spacing.md,
    paddingBottom: spacing.xxxl,
  },
  twoCol: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  field: {
    gap: 4,
  },
  lbl: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  input: {
    backgroundColor: colors.surface1,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    color: colors.textPrimary,
    paddingHorizontal: spacing.md,
    minHeight: 46,
    fontSize: 15,
  },
  compCard: {
    backgroundColor: colors.surface1,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    padding: spacing.md,
    gap: spacing.sm,
  },
  compTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  compGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  compItem: {
    gap: 2,
  },
  compLbl: {
    fontSize: 11,
    color: colors.textMuted,
  },
  compVal: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  hint: {
    fontSize: 12,
    color: colors.textMuted,
    lineHeight: 18,
  },
});
