import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { Plus, Search, Trash2, X } from 'lucide-react-native';
import { getServices } from '../services';
import type { Exercise, TemplateExercise } from '../types/models';
import { createId } from '../utils/id';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { MonoLabel } from '../components/ui/MonoLabel';
import { NumericStepper } from '../components/ui/NumericStepper';
import { ExerciseThumbnail } from '../components/exercises/ExerciseThumbnail';
import { getEquipmentLabelIt, getMuscleLabelIt } from '../utils/muscles';
import type { RootStackParamList } from '../navigation/types';

type RouteT = RouteProp<RootStackParamList, 'TemplateEditor'>;

export function TemplateEditorScreen() {
  const route = useRoute<RouteT>();
  const nav = useNavigation();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState(60);
  const [exercises, setExercises] = useState<TemplateExercise[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Exercise[]>([]);

  useEffect(() => {
    const id = route.params?.templateId;
    if (!id) return;
    getServices()
      .workouts.getTemplateById(id)
      .then((tpl) => {
        if (!tpl) return;
        setName(tpl.name);
        setDescription(tpl.description);
        setEstimatedMinutes(tpl.estimatedMinutes);
        setExercises(tpl.exercises);
      })
      .catch(() => {});
  }, [route.params?.templateId]);

  useEffect(() => {
    if (!pickerOpen) return;
    getServices()
      .exercises.search({ query, limit: 40 })
      .then(setResults)
      .catch(() => {});
  }, [pickerOpen, query]);

  const addExercise = (ex: Exercise) => {
    setExercises((prev) => [
      ...prev,
      {
        id: createId('tple'),
        templateId: route.params?.templateId ?? '',
        exerciseId: ex.id,
        exerciseName: ex.name,
        sortOrder: prev.length,
        targetSets: 3,
        targetReps: '8-12',
        restSeconds: 90,
      },
    ]);
    setPickerOpen(false);
    setQuery('');
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Nome richiesto', 'Inserisci un nome per la scheda.');
      return;
    }
    if (exercises.length === 0) {
      Alert.alert('Aggiungi esercizi', 'Inserisci almeno un esercizio nella scheda.');
      return;
    }
    await getServices().workouts.saveTemplate({
      id: route.params?.templateId,
      name,
      description,
      estimatedMinutes,
      exercises,
    });
    nav.goBack();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <SurfaceCard style={styles.card}>
          <View style={styles.field}>
            <MonoLabel>NOME SCHEDA</MonoLabel>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Es. Upper A Forza"
              placeholderTextColor={colors.textMuted}
            />
          </View>
          <View style={styles.field}>
            <MonoLabel>DESCRIZIONE</MonoLabel>
            <TextInput
              style={[styles.input, { minHeight: 68, textAlignVertical: 'top', paddingTop: 12 }]}
              value={description}
              onChangeText={setDescription}
              placeholder="Obiettivo, focus muscolare, note..."
              placeholderTextColor={colors.textMuted}
              multiline
            />
          </View>
          <NumericStepper
            label="DURATA STIMATA"
            value={estimatedMinutes}
            onChange={setEstimatedMinutes}
            step={5}
            min={15}
            max={180}
            unit="min"
          />
        </SurfaceCard>

        <View style={styles.listSection}>
          <MonoLabel>ESERCIZI ({exercises.length})</MonoLabel>
          {exercises.map((ex, idx) => (
            <SurfaceCard key={ex.id} style={styles.exCard}>
              <View style={styles.exTop}>
                <Text style={styles.exName} numberOfLines={2}>
                  {idx + 1}. {ex.exerciseName}
                </Text>
                <Pressable
                  onPress={() => setExercises((prev) => prev.filter((item) => item.id !== ex.id))}
                  style={styles.delBtn}
                >
                  <Trash2 size={16} color={colors.danger} />
                </Pressable>
              </View>
              <View style={styles.exControls}>
                <View style={styles.ctrlCol}>
                  <MonoLabel>SERIE</MonoLabel>
                  <TextInput
                    style={styles.smallInput}
                    keyboardType="numeric"
                    value={String(ex.targetSets)}
                    onChangeText={(v) =>
                      setExercises((prev) =>
                        prev.map((item) =>
                          item.id === ex.id ? { ...item, targetSets: Math.max(1, parseInt(v, 10) || 1) } : item
                        )
                      )
                    }
                  />
                </View>
                <View style={styles.ctrlCol}>
                  <MonoLabel>REPS</MonoLabel>
                  <TextInput
                    style={styles.smallInput}
                    value={ex.targetReps}
                    onChangeText={(v) =>
                      setExercises((prev) =>
                        prev.map((item) => (item.id === ex.id ? { ...item, targetReps: v } : item))
                      )
                    }
                  />
                </View>
                <View style={styles.ctrlCol}>
                  <MonoLabel>REC. (S)</MonoLabel>
                  <TextInput
                    style={styles.smallInput}
                    keyboardType="numeric"
                    value={String(ex.restSeconds)}
                    onChangeText={(v) =>
                      setExercises((prev) =>
                        prev.map((item) =>
                          item.id === ex.id
                            ? { ...item, restSeconds: Math.max(15, parseInt(v, 10) || 60) }
                            : item
                        )
                      )
                    }
                  />
                </View>
              </View>
            </SurfaceCard>
          ))}

          <TactileButton
            label="Aggiungi Esercizio da Libreria"
            variant="surface"
            icon={<Plus size={16} color={colors.textPrimary} />}
            onPress={() => setPickerOpen(true)}
          />
        </View>

        <TactileButton label="Salva Scheda" onPress={handleSave} />
      </ScrollView>

      <Modal visible={pickerOpen} animationType="slide" onRequestClose={() => setPickerOpen(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Scegli esercizio</Text>
            <Pressable onPress={() => setPickerOpen(false)} style={styles.closeBtn}>
              <X size={20} color={colors.textPrimary} />
            </Pressable>
          </View>
          <View style={styles.searchBox}>
            <Search size={18} color={colors.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Cerca esercizio, muscolo o attrezzo..."
              placeholderTextColor={colors.textMuted}
              value={query}
              onChangeText={setQuery}
            />
          </View>
          <ScrollView contentContainerStyle={styles.pickerList}>
            {results.map((ex) => (
              <Pressable key={ex.id} onPress={() => addExercise(ex)} style={styles.pickerItem}>
                <ExerciseThumbnail exercise={ex} size={50} borderRadius={10} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.pickerName} numberOfLines={2}>{ex.name}</Text>
                  <Text style={styles.pickerMeta}>
                    {getMuscleLabelIt(ex.primaryMuscles[0])} · {getEquipmentLabelIt(ex.equipment)}
                  </Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </SafeAreaView>
      </Modal>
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
  listSection: {
    gap: spacing.md,
  },
  exCard: {
    gap: spacing.md,
  },
  exTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  exName: {
    ...typography.bodyMedium,
    flex: 1,
  },
  delBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.sm,
    backgroundColor: colors.dangerMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exControls: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  ctrlCol: {
    flex: 1,
    gap: 4,
  },
  smallInput: {
    height: 44,
    backgroundColor: colors.surface2,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    color: colors.textPrimary,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  modalSafe: {
    flex: 1,
    backgroundColor: colors.bg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    ...typography.title,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.control,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface1,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: spacing.md,
    minHeight: 48,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 15,
  },
  pickerList: {
    gap: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  pickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface1,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm + 2,
  },
  pickerName: {
    ...typography.bodyMedium,
  },
  pickerMeta: {
    fontSize: 12,
    color: colors.textSecondary,
    textTransform: 'capitalize',
  },
});
