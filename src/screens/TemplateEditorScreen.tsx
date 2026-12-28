import React, { useEffect, useState } from 'react';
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
import { Plus, Trash2 } from 'lucide-react-native';
import { getServices } from '../services';
import type { Exercise, TemplateExercise } from '../types/models';
import { createId } from '../utils/id';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { MonoLabel } from '../components/ui/MonoLabel';
import { NumericStepper } from '../components/ui/NumericStepper';
import { ExerciseThumbnail } from '../components/exercises/ExerciseThumbnail';
import { ExercisePickerModal } from '../components/exercises/ExercisePickerModal';
import { useToast } from '../components/ui/Toast';
import type { RootStackParamList } from '../navigation/types';

type RouteT = RouteProp<RootStackParamList, 'TemplateEditor'>;
type NavT = NativeStackNavigationProp<RootStackParamList>;

export function TemplateEditorScreen() {
  const route = useRoute<RouteT>();
  const nav = useNavigation<NavT>();
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState(60);
  const [exercises, setExercises] = useState<TemplateExercise[]>([]);
  const [exerciseMap, setExerciseMap] = useState<Map<string, Exercise>>(new Map());
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    const svc = getServices();
    svc.exercises
      .search({ limit: 1200 })
      .then((list) => {
        const m = new Map<string, Exercise>();
        for (const e of list) m.set(e.id, e);
        setExerciseMap(m);
      })
      .catch(() => {});

    const id = route.params?.templateId;
    if (!id) return;
    svc.workouts
      .getTemplateById(id)
      .then((tpl) => {
        if (!tpl) return;
        setName(tpl.name);
        setDescription(tpl.description);
        setEstimatedMinutes(tpl.estimatedMinutes);
        setExercises(tpl.exercises);
      })
      .catch(() => {});
  }, [route.params?.templateId]);

  const addExercise = (ex: Exercise) => {
    setExerciseMap((prev) => {
      const next = new Map(prev);
      next.set(ex.id, ex);
      return next;
    });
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
  };

  const handleSave = async () => {
    if (!name.trim()) {
      showToast({ title: 'Nome richiesto', subtitle: 'Inserisci un nome per la scheda.', type: 'warning' });
      return;
    }
    if (exercises.length === 0) {
      showToast({ title: 'Aggiungi esercizi', subtitle: 'Inserisci almeno un esercizio.', type: 'warning' });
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
            <MonoLabel>Nome scheda</MonoLabel>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Es. Upper A"
              placeholderTextColor={colors.textMuted}
            />
          </View>
          <View style={styles.field}>
            <MonoLabel>Note</MonoLabel>
            <TextInput
              style={[styles.input, { minHeight: 60, textAlignVertical: 'top', paddingTop: 12 }]}
              value={description}
              onChangeText={setDescription}
              placeholder="Opzionale"
              placeholderTextColor={colors.textMuted}
              multiline
            />
          </View>
          <NumericStepper
            label="Durata stimata"
            value={estimatedMinutes}
            onChange={setEstimatedMinutes}
            step={5}
            min={15}
            max={180}
            unit="min"
          />
        </SurfaceCard>

        <View style={styles.listSection}>
          <MonoLabel>Esercizi ({exercises.length})</MonoLabel>
          {exercises.map((ex, idx) => (
            <SurfaceCard key={ex.id} style={styles.exCard}>
              <View style={styles.exTop}>
                <ExerciseThumbnail
                  exercise={exerciseMap.get(ex.exerciseId)}
                  size={40}
                  shape="circle"
                />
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
                  <MonoLabel>Serie</MonoLabel>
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
                  <MonoLabel>Reps</MonoLabel>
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
                  <MonoLabel>Rec. (s)</MonoLabel>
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
            label="Aggiungi esercizio"
            variant="surface"
            icon={<Plus size={16} color={colors.textPrimary} />}
            onPress={() => setPickerOpen(true)}
          />
        </View>

        <TactileButton label="Salva scheda" onPress={handleSave} />
      </ScrollView>

      <ExercisePickerModal
        visible={pickerOpen}
        mode="add"
        onClose={() => setPickerOpen(false)}
        onSelect={addExercise}
        onInspectExercise={(ex) => {
          setPickerOpen(false);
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
    gap: spacing.sm + 2,
  },
  exName: {
    ...typography.bodyMedium,
    flex: 1,
  },
  delBtn: {
    width: 38,
    height: 38,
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
});
