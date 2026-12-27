import React, { useCallback, useState } from 'react';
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
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  X,
} from 'lucide-react-native';
import { getServices } from '../services';
import type {
  DailyNutritionSummary,
  MealType,
  NutritionGoals,
} from '../types/models';
import {
  formatItalianDate,
  shiftLocalDate,
  toLocalDateString,
} from '../utils/exifDate';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { ChipFilter } from '../components/ui/ChipFilter';
import { MonoLabel } from '../components/ui/MonoLabel';
import { MacroRings } from '../components/charts/MacroRings';
import type { RootStackParamList } from '../navigation/types';

type RootNav = NativeStackNavigationProp<RootStackParamList>;

const MEAL_SECTIONS: Array<{ type: MealType; label: string }> = [
  { type: 'breakfast', label: 'Colazione' },
  { type: 'lunch', label: 'Pranzo' },
  { type: 'dinner', label: 'Cena' },
  { type: 'snack', label: 'Spuntini' },
];

export function NutritionScreen() {
  const nav = useNavigation<RootNav>();
  const [logDate, setLogDate] = useState(toLocalDateString());
  const [summary, setSummary] = useState<DailyNutritionSummary>({
    logDate,
    calories: 0,
    proteinG: 0,
    carbsG: 0,
    fatG: 0,
    entries: [],
  });
  const [goals, setGoals] = useState<NutritionGoals>({
    calories: 2400,
    proteinG: 165,
    carbsG: 260,
    fatG: 75,
  });

  // Manual entry modal
  const [addOpen, setAddOpen] = useState(false);
  const [mealType, setMealType] = useState<MealType>('lunch');
  const [name, setName] = useState('');
  const [grams, setGrams] = useState('200');
  const [kcal, setKcal] = useState('');
  const [prot, setProt] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');

  const load = useCallback(async () => {
    const svc = getServices();
    const [sum, g] = await Promise.all([
      svc.nutrition.getDailySummary(logDate),
      svc.nutrition.getGoals(),
    ]);
    setSummary(sum);
    setGoals(g);
  }, [logDate]);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load])
  );

  const openAddForMeal = (type: MealType) => {
    setMealType(type);
    setName('');
    setGrams('200');
    setKcal('');
    setProt('');
    setCarbs('');
    setFat('');
    setAddOpen(true);
  };

  const handleAddManual = async () => {
    if (!name.trim()) {
      Alert.alert('Nome richiesto', 'Inserisci il nome dell’alimento o del pasto.');
      return;
    }
    await getServices().nutrition.addEntry({
      logDate,
      mealType,
      name: name.trim(),
      portionGrams: Math.max(1, Number(grams) || 100),
      calories: Math.max(0, Number(kcal) || 0),
      proteinG: Math.max(0, Number(prot.replace(',', '.')) || 0),
      carbsG: Math.max(0, Number(carbs.replace(',', '.')) || 0),
      fatG: Math.max(0, Number(fat.replace(',', '.')) || 0),
      source: 'manual',
    });
    setAddOpen(false);
    load();
  };

  const handleDelete = (id: string, entryName: string) => {
    Alert.alert('Rimuovi voce', `Eliminare "${entryName}" dal diario?`, [
      { text: 'Annulla', style: 'cancel' },
      {
        text: 'Elimina',
        style: 'destructive',
        onPress: async () => {
          await getServices().nutrition.deleteEntry(id);
          load();
        },
      },
    ]);
  };

  const isToday = logDate === toLocalDateString();

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View>
            <MonoLabel color={colors.accent}>DIARIO ALIMENTARE</MonoLabel>
            <Text style={styles.title}>Nutrizione</Text>
          </View>
          <TactileButton
            label="Scansiona"
            compact
            icon={<Camera size={16} color={colors.onAccent} />}
            onPress={() => nav.navigate('FoodScanner', { logDate })}
          />
        </View>

        {/* Selettore Data */}
        <View style={styles.dateBar}>
          <Pressable
            onPress={() => setLogDate((d) => shiftLocalDate(d, -1))}
            style={styles.dateArrow}
            accessibilityLabel="Giorno precedente"
          >
            <ChevronLeft size={20} color={colors.textPrimary} />
          </Pressable>
          <View style={styles.dateCenter}>
            <Text style={styles.dateText}>{formatItalianDate(logDate)}</Text>
            {isToday ? <MonoLabel color={colors.accent}>OGGI</MonoLabel> : null}
          </View>
          <Pressable
            onPress={() => setLogDate((d) => shiftLocalDate(d, 1))}
            style={styles.dateArrow}
            accessibilityLabel="Giorno successivo"
          >
            <ChevronRight size={20} color={colors.textPrimary} />
          </Pressable>
        </View>

        {/* Riepilogo Macro */}
        <SurfaceCard style={styles.ringsCard}>
          <MacroRings
            calories={summary.calories}
            goalCalories={goals.calories}
            proteinG={summary.proteinG}
            goalProteinG={goals.proteinG}
            carbsG={summary.carbsG}
            goalCarbsG={goals.carbsG}
            fatG={summary.fatG}
            goalFatG={goals.fatG}
          />
          <View style={styles.quickTotals}>
            <Text style={styles.totalText}>
              Totale: <Text style={styles.bold}>{summary.calories}</Text> / {goals.calories} kcal
            </Text>
            <Pressable onPress={() => nav.navigate('Settings')} hitSlop={8}>
              <Text style={styles.editGoals}>Modifica obiettivi</Text>
            </Pressable>
          </View>
        </SurfaceCard>

        {/* Sezioni Pasti */}
        {MEAL_SECTIONS.map((sec) => {
          const items = summary.entries.filter((e) => e.mealType === sec.type);
          const mealKcal = items.reduce((acc, i) => acc + i.calories, 0);
          return (
            <SurfaceCard key={sec.type} style={styles.mealCard}>
              <View style={styles.mealHeader}>
                <View>
                  <Text style={styles.mealTitle}>{sec.label}</Text>
                  <Text style={styles.mealKcal}>{Math.round(mealKcal)} kcal</Text>
                </View>
                <Pressable
                  onPress={() => openAddForMeal(sec.type)}
                  style={styles.addSmall}
                  accessibilityLabel={`Aggiungi a ${sec.label}`}
                >
                  <Plus size={18} color={colors.accent} />
                </Pressable>
              </View>

              {items.length === 0 ? (
                <Text style={styles.emptyMeal}>Nessun alimento registrato.</Text>
              ) : (
                items.map((item) => (
                  <View key={item.id} style={styles.entryRow}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={styles.entryTitleLine}>
                        <Text style={styles.entryName} numberOfLines={1}>
                          {item.name}
                        </Text>
                        {item.source === 'ai_scan' ? (
                          <View style={styles.aiTag}>
                            <Text style={styles.aiTagText}>AI</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.entryMeta}>
                        {item.portionGrams}g · P {item.proteinG}g · C {item.carbsG}g · G {item.fatG}g
                      </Text>
                    </View>
                    <Text style={styles.entryKcal}>{Math.round(item.calories)}</Text>
                    <Pressable
                      onPress={() => handleDelete(item.id, item.name)}
                      hitSlop={8}
                      style={styles.delIcon}
                    >
                      <Trash2 size={15} color={colors.textMuted} />
                    </Pressable>
                  </View>
                ))
              )}
            </SurfaceCard>
          );
        })}
      </ScrollView>

      {/* Modal Aggiunta Manuale */}
      <Modal visible={addOpen} animationType="slide" onRequestClose={() => setAddOpen(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Aggiungi alimento</Text>
            <Pressable onPress={() => setAddOpen(false)} style={styles.closeBtn}>
              <X size={20} color={colors.textPrimary} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            <View style={styles.chipRow}>
              {MEAL_SECTIONS.map((m) => (
                <ChipFilter
                  key={m.type}
                  label={m.label}
                  active={mealType === m.type}
                  onPress={() => setMealType(m.type)}
                />
              ))}
            </View>
            <View style={styles.field}>
              <MonoLabel>NOME ALIMENTO / PIATTO</MonoLabel>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder="Es. Yogurt greco 0% + avena"
                placeholderTextColor={colors.textMuted}
              />
            </View>
            <View style={styles.twoCol}>
              <View style={[styles.field, styles.flex1]}>
                <MonoLabel>PORZIONE (G)</MonoLabel>
                <TextInput
                  style={[styles.input, typography.tabular]}
                  keyboardType="numeric"
                  value={grams}
                  onChangeText={setGrams}
                />
              </View>
              <View style={[styles.field, styles.flex1]}>
                <MonoLabel>CALORIE (KCAL)</MonoLabel>
                <TextInput
                  style={[styles.input, typography.tabular]}
                  keyboardType="numeric"
                  value={kcal}
                  onChangeText={setKcal}
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                />
              </View>
            </View>
            <View style={styles.threeCol}>
              <View style={[styles.field, styles.flex1]}>
                <MonoLabel>PROT. (G)</MonoLabel>
                <TextInput
                  style={[styles.input, typography.tabular]}
                  keyboardType="decimal-pad"
                  value={prot}
                  onChangeText={setProt}
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                />
              </View>
              <View style={[styles.field, styles.flex1]}>
                <MonoLabel>CARB. (G)</MonoLabel>
                <TextInput
                  style={[styles.input, typography.tabular]}
                  keyboardType="decimal-pad"
                  value={carbs}
                  onChangeText={setCarbs}
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                />
              </View>
              <View style={[styles.field, styles.flex1]}>
                <MonoLabel>GRASSI (G)</MonoLabel>
                <TextInput
                  style={[styles.input, typography.tabular]}
                  keyboardType="decimal-pad"
                  value={fat}
                  onChangeText={setFat}
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                />
              </View>
            </View>
            <TactileButton label="Salva nel Diario" onPress={handleAddManual} />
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
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  title: {
    ...typography.display,
    fontSize: 28,
  },
  dateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface1,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xs,
  },
  dateArrow: {
    width: 44,
    height: 44,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateCenter: {
    alignItems: 'center',
    gap: 2,
  },
  dateText: {
    ...typography.bodyMedium,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  ringsCard: {
    gap: spacing.md,
  },
  quickTotals: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  totalText: {
    fontSize: 13,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  bold: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  editGoals: {
    fontSize: 13,
    color: colors.accent,
    fontWeight: '600',
  },
  mealCard: {
    gap: spacing.md,
  },
  mealHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  mealTitle: {
    ...typography.section,
  },
  mealKcal: {
    fontSize: 12,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  addSmall: {
    width: 40,
    height: 40,
    borderRadius: radii.inner,
    backgroundColor: colors.accentMuted,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyMeal: {
    fontSize: 13,
    color: colors.textMuted,
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  entryTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  entryName: {
    ...typography.bodyMedium,
    flexShrink: 1,
  },
  aiTag: {
    backgroundColor: colors.secondaryMuted,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  aiTagText: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.secondary,
  },
  entryMeta: {
    fontSize: 12,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  entryKcal: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  delIcon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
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
  modalBody: {
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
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
  twoCol: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  threeCol: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flex1: {
    flex: 1,
  },
});
