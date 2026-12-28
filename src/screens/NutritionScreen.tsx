import React, { useCallback, useMemo, useState } from 'react';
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
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  BookmarkPlus,
  Camera,
  ChevronLeft,
  ChevronRight,
  Copy,
  Plus,
  Scale,
  Search,
  Trash2,
  X,
} from 'lucide-react-native';
import { getServices } from '../services';
import type {
  BodyMetric,
  DailyNutritionSummary,
  MealType,
  NutritionEntry,
  NutritionGoals,
  SavedFood,
  SavedMeal,
  UserProfile,
} from '../types/models';
import { estimateBodyComposition } from '../utils/bodyComposition';
import {
  formatItalianDate,
  shiftLocalDate,
  toLocalDateString,
} from '../utils/exifDate';
import { normalizeFoodKey, scaleSavedFoodForGrams } from '../utils/nutritionHelpers';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { ChipFilter } from '../components/ui/ChipFilter';
import { MonoLabel } from '../components/ui/MonoLabel';
import { MacroRings } from '../components/charts/MacroRings';
import { BodyMeasurementsModal } from '../components/progress/BodyMeasurementsModal';
import { useToast } from '../components/ui/Toast';
import { useConfirm } from '../components/ui/ConfirmDialog';
import type { RootStackParamList } from '../navigation/types';

type RootNav = NativeStackNavigationProp<RootStackParamList>;
type AddModalTab = 'saved' | 'meals' | 'manual';

const MEAL_SECTIONS: Array<{ type: MealType; label: string }> = [
  { type: 'breakfast', label: 'Colazione' },
  { type: 'lunch', label: 'Pranzo' },
  { type: 'dinner', label: 'Cena' },
  { type: 'snack', label: 'Spuntini' },
];

export function NutritionScreen() {
  const nav = useNavigation<RootNav>();
  const { showToast } = useToast();
  const { confirm } = useConfirm();
  const [logDate, setLogDate] = useState(toLocalDateString());
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [dayMetric, setDayMetric] = useState<BodyMetric | null>(null);
  const [latestMetric, setLatestMetric] = useState<BodyMetric | null>(null);
  const [measureModalOpen, setMeasureModalOpen] = useState(false);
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
  const [savedFoods, setSavedFoods] = useState<SavedFood[]>([]);
  const [savedMeals, setSavedMeals] = useState<SavedMeal[]>([]);

  // Add modal state
  const [addOpen, setAddOpen] = useState(false);
  const [modalTab, setModalTab] = useState<AddModalTab>('manual');
  const [foodQuery, setFoodQuery] = useState('');
  const [mealType, setMealType] = useState<MealType>('lunch');
  const [selectedSavedFood, setSelectedSavedFood] = useState<SavedFood | null>(null);
  const [name, setName] = useState('');
  const [grams, setGrams] = useState('100');
  const [kcal, setKcal] = useState('');
  const [prot, setProt] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');

  // Save meal template modal
  const [saveMealOpen, setSaveMealOpen] = useState(false);
  const [saveMealType, setSaveMealType] = useState<MealType>('breakfast');
  const [saveMealItems, setSaveMealItems] = useState<NutritionEntry[]>([]);
  const [saveMealName, setSaveMealName] = useState('');

  const load = useCallback(async () => {
    const svc = getServices();
    const [sum, g, foods, meals, prof, bmDate, bmList] = await Promise.all([
      svc.nutrition.getDailySummary(logDate),
      svc.nutrition.getGoals(),
      svc.nutrition.listSavedFoods('', 80),
      svc.nutrition.listSavedMeals(),
      svc.profile.getProfile(),
      svc.progress.getBodyMetricByDate(logDate),
      svc.progress.listBodyMetrics(1),
    ]);
    setSummary(sum);
    setGoals(g);
    setSavedFoods(foods);
    setSavedMeals(meals);
    setProfile(prof);
    setDayMetric(bmDate);
    setLatestMetric(bmList[0] ?? null);
  }, [logDate]);

  const activeMetric = dayMetric ?? latestMetric;
  const activeBodyComp = useMemo(() => {
    if (!profile || !activeMetric) return null;
    return estimateBodyComposition({
      sex: profile.sex,
      heightCm: profile.heightCm,
      weightKg: activeMetric.weightKg,
      neckCm: activeMetric.neckCm,
      waistCm: activeMetric.waistCm,
      hipsCm: activeMetric.hipsCm,
    });
  }, [profile, activeMetric]);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load])
  );

  const filteredSavedFoods = useMemo(() => {
    const q = normalizeFoodKey(foodQuery);
    if (!q) return savedFoods;
    return savedFoods.filter((f) => f.normalizedName.includes(q));
  }, [savedFoods, foodQuery]);

  const openAddForMeal = (type: MealType) => {
    setMealType(type);
    setFoodQuery('');
    setSelectedSavedFood(null);
    setName('');
    setGrams('100');
    setKcal('');
    setProt('');
    setCarbs('');
    setFat('');
    setModalTab(savedFoods.length > 0 ? 'saved' : 'manual');
    setAddOpen(true);
  };

  const handleSelectSavedFood = (food: SavedFood) => {
    const defaultGrams = food.lastPortionGrams > 0 ? food.lastPortionGrams : 100;
    const scaled = scaleSavedFoodForGrams(food, defaultGrams);
    setSelectedSavedFood(food);
    setName(food.name);
    setGrams(String(defaultGrams));
    setKcal(String(scaled.calories));
    setProt(String(scaled.proteinG));
    setCarbs(String(scaled.carbsG));
    setFat(String(scaled.fatG));
    setModalTab('manual');
  };

  const handleGramsChange = (raw: string) => {
    setGrams(raw);
    if (!selectedSavedFood) return;
    const g = parseFloat(raw.replace(',', '.'));
    if (!Number.isFinite(g) || g <= 0) return;
    const scaled = scaleSavedFoodForGrams(selectedSavedFood, g);
    setKcal(String(scaled.calories));
    setProt(String(scaled.proteinG));
    setCarbs(String(scaled.carbsG));
    setFat(String(scaled.fatG));
  };

  const handleAddManual = async () => {
    if (!name.trim()) {
      showToast({ title: 'Nome richiesto', subtitle: 'Inserisci il nome dell’alimento.', type: 'warning' });
      return;
    }
    await getServices().nutrition.addEntry({
      logDate,
      mealType,
      name: name.trim(),
      portionGrams: Math.max(1, Number(grams.replace(',', '.')) || 100),
      calories: Math.max(0, Number(kcal) || 0),
      proteinG: Math.max(0, Number(prot.replace(',', '.')) || 0),
      carbsG: Math.max(0, Number(carbs.replace(',', '.')) || 0),
      fatG: Math.max(0, Number(fat.replace(',', '.')) || 0),
      source: 'manual',
    });
    setAddOpen(false);
    showToast({ title: 'Alimento aggiunto' });
    load();
  };

  const handleApplySavedMeal = async (meal: SavedMeal) => {
    await getServices().nutrition.applySavedMeal(meal.id, logDate, mealType);
    setAddOpen(false);
    showToast({ title: `"${meal.name}" aggiunto` });
    load();
  };

  const handleDeleteSavedFood = async (food: SavedFood) => {
    const ok = await confirm({
      title: 'Rimuovi alimento salvato',
      message: `Eliminare "${food.name}" dai salvati?`,
      confirmLabel: 'Elimina',
      destructive: true,
    });
    if (!ok) return;
    await getServices().nutrition.deleteSavedFood(food.id);
    showToast({ title: 'Alimento rimosso' });
    load();
  };

  const handleDeleteSavedMeal = async (meal: SavedMeal) => {
    const ok = await confirm({
      title: 'Elimina pasto salvato',
      message: `Eliminare "${meal.name}"?`,
      confirmLabel: 'Elimina',
      destructive: true,
    });
    if (!ok) return;
    await getServices().nutrition.deleteSavedMeal(meal.id);
    showToast({ title: 'Pasto eliminato' });
    load();
  };

  const handleCopyFromYesterday = async (type: MealType, label: string) => {
    const yesterday = shiftLocalDate(logDate, -1);
    const copied = await getServices().nutrition.copyMealFromDate(yesterday, logDate, type);
    if (copied === 0) {
      showToast({ title: 'Nessun alimento ieri', subtitle: label, type: 'info' });
      return;
    }
    showToast({ title: `${copied} voci copiate da ieri`, subtitle: label });
    load();
  };

  const openSaveMealModal = (type: MealType, label: string, items: NutritionEntry[]) => {
    setSaveMealType(type);
    setSaveMealItems(items);
    setSaveMealName(`${label} standard`);
    setSaveMealOpen(true);
  };

  const handleConfirmSaveMeal = async () => {
    if (!saveMealName.trim() || saveMealItems.length === 0) return;
    await getServices().nutrition.saveMealTemplate({
      name: saveMealName.trim(),
      defaultMealType: saveMealType,
      items: saveMealItems.map((i) => ({
        name: i.name,
        portionGrams: i.portionGrams,
        calories: i.calories,
        proteinG: i.proteinG,
        carbsG: i.carbsG,
        fatG: i.fatG,
      })),
    });
    setSaveMealOpen(false);
    await load();
    showToast({ title: 'Pasto salvato', subtitle: saveMealName.trim() });
  };

  const handleDelete = async (id: string, entryName: string) => {
    const ok = await confirm({
      title: 'Rimuovi voce',
      message: `Eliminare "${entryName}" dal diario?`,
      confirmLabel: 'Elimina',
      destructive: true,
    });
    if (!ok) return;
    await getServices().nutrition.deleteEntry(id);
    load();
  };

  const isToday = logDate === toLocalDateString();

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>Nutrizione</Text>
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

        {/* Peso e Misure (sincronizzate per data con Foto) */}
        <SurfaceCard style={styles.measureCard}>
          <View style={styles.mealHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Scale size={17} color={colors.secondary} />
              <Text style={styles.mealTitle}>Peso e Misure</Text>
            </View>
            <Pressable
              onPress={() => setMeasureModalOpen(true)}
              style={styles.measureBtn}
            >
              <Text style={styles.measureBtnTxt}>
                {dayMetric ? 'Modifica' : '+ Misure'}
              </Text>
            </Pressable>
          </View>
          {activeMetric ? (
            <View style={styles.measureChips}>
              {activeMetric.weightKg != null ? (
                <Text style={styles.mChip}>{activeMetric.weightKg} kg</Text>
              ) : null}
              {activeMetric.waistCm != null ? (
                <Text style={styles.mChip}>Vita {activeMetric.waistCm} cm</Text>
              ) : null}
              {activeMetric.neckCm != null ? (
                <Text style={styles.mChip}>Collo {activeMetric.neckCm} cm</Text>
              ) : null}
              {activeBodyComp ? (
                <>
                  <Text style={[styles.mChip, { color: colors.secondary }]}>
                    BF {activeBodyComp.bfPct}%
                  </Text>
                  {activeBodyComp.leanMassKg != null ? (
                    <Text style={[styles.mChip, { color: colors.accent }]}>
                      FFM {activeBodyComp.leanMassKg} kg
                    </Text>
                  ) : null}
                </>
              ) : null}
            </View>
          ) : (
            <Text style={styles.emptyMeal}>Nessuna misura registrata.</Text>
          )}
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

              <View style={styles.mealActions}>
                <Pressable
                  onPress={() => handleCopyFromYesterday(sec.type, sec.label)}
                  style={styles.mealActionBtn}
                >
                  <Copy size={13} color={colors.secondary} />
                  <Text style={styles.mealActionTxt}>Copia da ieri</Text>
                </Pressable>
                {items.length > 0 ? (
                  <Pressable
                    onPress={() => openSaveMealModal(sec.type, sec.label, items)}
                    style={styles.mealActionBtn}
                  >
                    <BookmarkPlus size={13} color={colors.accent} />
                    <Text style={[styles.mealActionTxt, { color: colors.accent }]}>
                      Salva come pasto
                    </Text>
                  </Pressable>
                ) : null}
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

      {/* Modal Aggiunta Alimento (Recenti / Salvati | I miei pasti | Manuale) */}
      <Modal visible={addOpen} animationType="slide" onRequestClose={() => setAddOpen(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Aggiungi alimento</Text>
            <Pressable onPress={() => setAddOpen(false)} style={styles.closeBtn}>
              <X size={20} color={colors.textPrimary} />
            </Pressable>
          </View>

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

          <View style={styles.segment}>
            {(
              [
                { key: 'saved', label: 'Recenti / Salvati' },
                { key: 'meals', label: 'I miei pasti' },
                { key: 'manual', label: 'Manuale' },
              ] as const
            ).map((t) => (
              <Pressable
                key={t.key}
                onPress={() => setModalTab(t.key)}
                style={[styles.segBtn, modalTab === t.key && styles.segBtnActive]}
              >
                <Text
                  style={[styles.segText, modalTab === t.key && styles.segTextActive]}
                  numberOfLines={1}
                >
                  {t.label}
                </Text>
              </Pressable>
            ))}
          </View>

          {modalTab === 'saved' ? (
            <View style={{ flex: 1, gap: spacing.sm }}>
              <View style={styles.searchWrap}>
                <Search size={17} color={colors.textMuted} />
                <TextInput
                  style={styles.searchInput}
                  value={foodQuery}
                  onChangeText={setFoodQuery}
                  placeholder="Cerca cibo salvato..."
                  placeholderTextColor={colors.textMuted}
                />
                {foodQuery ? (
                  <Pressable onPress={() => setFoodQuery('')} hitSlop={8}>
                    <X size={15} color={colors.textMuted} />
                  </Pressable>
                ) : null}
              </View>
              <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
                {filteredSavedFoods.length === 0 ? (
                  <Text style={styles.emptyMeal}>
                    Nessun cibo salvato. Ogni alimento aggiunto o scansionato verrà salvato automaticamente qui.
                  </Text>
                ) : (
                  filteredSavedFoods.map((food) => (
                    <Pressable
                      key={food.id}
                      onPress={() => handleSelectSavedFood(food)}
                      style={({ pressed }) => [styles.savedRow, pressed && { opacity: 0.78 }]}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={styles.savedName} numberOfLines={1}>
                          {food.name}
                        </Text>
                        <Text style={styles.savedMeta}>
                          100g: {Math.round(food.kcalPer100g)} kcal · P {food.proteinPer100g}g · C{' '}
                          {food.carbsPer100g}g · G {food.fatPer100g}g
                        </Text>
                        <Text style={styles.savedPortion}>
                          Ultima porzione: {food.lastPortionGrams}g
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => handleDeleteSavedFood(food)}
                        hitSlop={8}
                        style={styles.delIcon}
                      >
                        <Trash2 size={15} color={colors.textMuted} />
                      </Pressable>
                    </Pressable>
                  ))
                )}
              </ScrollView>
            </View>
          ) : modalTab === 'meals' ? (
            <ScrollView contentContainerStyle={styles.modalBody}>
              {savedMeals.length === 0 ? (
                <Text style={styles.emptyMeal}>
                  Nessun pasto salvato. Usa &quot;Salva come pasto&quot; dentro Colazione, Pranzo, Cena o Spuntini.
                </Text>
              ) : (
                savedMeals.map((meal) => (
                  <View key={meal.id} style={styles.savedMealCard}>
                    <View style={styles.savedMealTop}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={styles.savedName} numberOfLines={1}>
                          {meal.name}
                        </Text>
                        <Text style={styles.savedMeta}>
                          {meal.items.length} alimenti · {meal.totalCalories} kcal · P{' '}
                          {meal.totalProteinG}g · C {meal.totalCarbsG}g · G {meal.totalFatG}g
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => handleDeleteSavedMeal(meal)}
                        hitSlop={8}
                        style={styles.delIcon}
                      >
                        <Trash2 size={15} color={colors.textMuted} />
                      </Pressable>
                    </View>
                    <TactileButton
                      label="Aggiungi"
                      compact
                      onPress={() => handleApplySavedMeal(meal)}
                    />
                  </View>
                ))
              )}
            </ScrollView>
          ) : (
            <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
              {selectedSavedFood ? (
                <View style={styles.scaledHint}>
                  <Text style={styles.scaledHintTxt}>
                    Ricalcolo automatico dai valori per 100g
                  </Text>
                  <Pressable onPress={() => setSelectedSavedFood(null)} hitSlop={6}>
                    <X size={14} color={colors.secondary} />
                  </Pressable>
                </View>
              ) : null}
              <View style={styles.field}>
                <MonoLabel>NOME ALIMENTO / PIATTO</MonoLabel>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={(txt) => {
                    setName(txt);
                    if (selectedSavedFood && normalizeFoodKey(txt) !== selectedSavedFood.normalizedName) {
                      setSelectedSavedFood(null);
                    }
                  }}
                  placeholder="Es. Pasta Lidl"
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
                    onChangeText={handleGramsChange}
                  />
                </View>
                <View style={[styles.field, styles.flex1]}>
                  <MonoLabel>CALORIE (KCAL)</MonoLabel>
                  <TextInput
                    style={[styles.input, typography.tabular]}
                    keyboardType="numeric"
                    value={kcal}
                    onChangeText={(v) => {
                      setSelectedSavedFood(null);
                      setKcal(v);
                    }}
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
                    onChangeText={(v) => {
                      setSelectedSavedFood(null);
                      setProt(v);
                    }}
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
                    onChangeText={(v) => {
                      setSelectedSavedFood(null);
                      setCarbs(v);
                    }}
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
                    onChangeText={(v) => {
                      setSelectedSavedFood(null);
                      setFat(v);
                    }}
                    placeholder="0"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
              </View>
              <TactileButton label="Salva nel Diario" onPress={handleAddManual} />
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>

      {/* Modale rinomina e salva come pasto */}
      <Modal
        visible={saveMealOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSaveMealOpen(false)}
      >
        <View style={styles.dialogBackdrop}>
          <View style={styles.dialogCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.dialogTitle}>Salva come pasto</Text>
              <Pressable onPress={() => setSaveMealOpen(false)} hitSlop={8}>
                <X size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <TextInput
              style={styles.input}
              value={saveMealName}
              onChangeText={setSaveMealName}
              placeholder="Es. Colazione standard"
              placeholderTextColor={colors.textMuted}
              autoFocus
            />
            <TactileButton label="Salva pasto" onPress={handleConfirmSaveMeal} />
          </View>
        </View>
      </Modal>

      <BodyMeasurementsModal
        visible={measureModalOpen}
        date={logDate}
        existing={dayMetric}
        sex={profile?.sex ?? 'male'}
        heightCm={profile?.heightCm ?? null}
        onSave={async (payload) => {
          await getServices().progress.saveBodyMetric(payload);
          await load();
        }}
        onClose={() => setMeasureModalOpen(false)}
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
    gap: spacing.sm + 2,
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
  mealActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  mealActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surface2,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    minHeight: 30,
  },
  mealActionTxt: {
    fontSize: 11.5,
    fontWeight: '600',
    color: colors.secondary,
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
    lineHeight: 19,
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
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.surface1,
    borderRadius: radii.control,
    padding: 3,
    gap: 3,
  },
  segBtn: {
    flex: 1,
    minHeight: 36,
    borderRadius: radii.sm + 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  segBtnActive: {
    backgroundColor: colors.surface3,
  },
  segText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  segTextActive: {
    color: colors.textPrimary,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface1,
    borderRadius: radii.control,
    paddingHorizontal: spacing.md,
    minHeight: 44,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 14,
  },
  modalBody: {
    gap: spacing.sm + 2,
    paddingBottom: spacing.xxl,
  },
  savedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface1,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  savedName: {
    fontSize: 14.5,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  savedMeta: {
    fontSize: 12,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  savedPortion: {
    fontSize: 11,
    color: colors.accent,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  savedMealCard: {
    backgroundColor: colors.surface1,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm + 2,
  },
  savedMealTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  scaledHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.secondaryMuted,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  scaledHintTxt: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.secondary,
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
  dialogBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.62)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  dialogCard: {
    backgroundColor: colors.surface1,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.lg,
    gap: spacing.md,
  },
  dialogTitle: {
    ...typography.title,
    fontSize: 19,
  },
  measureCard: {
    gap: spacing.sm,
  },
  measureBtn: {
    backgroundColor: colors.secondaryMuted,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    minHeight: 32,
    justifyContent: 'center',
  },
  measureBtnTxt: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.secondary,
  },
  measureChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  mChip: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    backgroundColor: colors.bg,
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontVariant: ['tabular-nums'],
  },
});
