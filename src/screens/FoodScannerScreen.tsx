import React, { useState } from 'react';
import {
  Image,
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
import * as ImagePicker from 'expo-image-picker';
import Slider from '@react-native-community/slider';
import { Camera, CheckCircle2, ImagePlus, Settings } from 'lucide-react-native';
import { getServices } from '../services';
import {
  analyzeFoodImage,
  getSimulatedFoodResult,
} from '../services/ai/visionService';
import type { MealType, ScannedFoodResult } from '../types/models';
import { toLocalDateString } from '../utils/exifDate';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { ChipFilter } from '../components/ui/ChipFilter';
import { MonoLabel } from '../components/ui/MonoLabel';
import { useToast } from '../components/ui/Toast';
import type { RootStackParamList } from '../navigation/types';

type RouteT = RouteProp<RootStackParamList, 'FoodScanner'>;
type NavT = NativeStackNavigationProp<RootStackParamList>;

const MEALS: Array<{ type: MealType; label: string }> = [
  { type: 'breakfast', label: 'Colazione' },
  { type: 'lunch', label: 'Pranzo' },
  { type: 'dinner', label: 'Cena' },
  { type: 'snack', label: 'Spuntino' },
];

export function FoodScannerScreen() {
  const route = useRoute<RouteT>();
  const nav = useNavigation<NavT>();
  const { showToast } = useToast();
  const logDate = route.params?.logDate ?? toLocalDateString();

  const [imageUri, setImageUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [needsKey, setNeedsKey] = useState(false);
  const [result, setResult] = useState<ScannedFoodResult | null>(null);

  // Valori modificabili con slider porzione
  const [mealType, setMealType] = useState<MealType>('lunch');
  const [portionScale, setPortionScale] = useState(1);
  const [dishName, setDishName] = useState('');
  const [calories, setCalories] = useState('');
  const [proteinG, setProteinG] = useState('');
  const [carbsG, setCarbsG] = useState('');
  const [fatG, setFatG] = useState('');
  const [baseResult, setBaseResult] = useState<ScannedFoodResult | null>(null);

  const applyScanned = (res: ScannedFoodResult) => {
    setResult(res);
    setBaseResult(res);
    setPortionScale(1);
    setDishName(res.dishName);
    setCalories(String(res.calories));
    setProteinG(String(res.proteinG));
    setCarbsG(String(res.carbsG));
    setFatG(String(res.fatG));
  };

  const handleScaleChange = (scale: number) => {
    setPortionScale(scale);
    if (!baseResult) return;
    setCalories(String(Math.round(baseResult.calories * scale)));
    setProteinG(String(Math.round(baseResult.proteinG * scale * 10) / 10));
    setCarbsG(String(Math.round(baseResult.carbsG * scale * 10) / 10));
    setFatG(String(Math.round(baseResult.fatG * scale * 10) / 10));
  };

  const processAsset = async (asset: ImagePicker.ImagePickerAsset) => {
    setImageUri(asset.uri);
    setNeedsKey(false);
    setLoading(true);
    try {
      const svc = getServices();
      const base64 = asset.base64 ?? (await svc.media.readAsBase64(asset.uri));
      const scanned = await analyzeFoodImage(base64, asset.mimeType ?? 'image/jpeg');
      applyScanned(scanned);
    } catch (e) {
      if (e instanceof Error && e.message === 'API_KEY_MISSING') {
        setNeedsKey(true);
      } else {
        showToast({
          title: 'Errore scansione',
          subtitle: e instanceof Error ? e.message : 'Impossibile analizzare il piatto.',
          type: 'error',
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      showToast({ title: 'Permesso fotocamera necessario', type: 'warning' });
      return;
    }
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      base64: true,
    });
    if (!res.canceled && res.assets[0]) processAsset(res.assets[0]);
  };

  const pickGallery = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showToast({ title: 'Permesso galleria necessario', type: 'warning' });
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      base64: true,
    });
    if (!res.canceled && res.assets[0]) processAsset(res.assets[0]);
  };

  const handleSave = async () => {
    const grams = Math.round((baseResult?.portionGrams ?? 250) * portionScale);
    await getServices().nutrition.addEntry({
      logDate,
      mealType,
      name: dishName.trim() || 'Piatto scansionato',
      portionGrams: grams,
      calories: Math.max(0, Number(calories) || 0),
      proteinG: Math.max(0, Number(proteinG.replace(',', '.')) || 0),
      carbsG: Math.max(0, Number(carbsG.replace(',', '.')) || 0),
      fatG: Math.max(0, Number(fatG.replace(',', '.')) || 0),
      source: 'ai_scan',
      confidence: result?.confidence ?? null,
      imageUri,
    });
    nav.goBack();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {imageUri ? (
          <View style={styles.previewWrap}>
            <Image source={{ uri: imageUri }} style={styles.previewImg} resizeMode="cover" />
          </View>
        ) : (
          <SurfaceCard style={styles.heroCard}>
            <MonoLabel color={colors.accent}>SCANNER CALORIE AI</MonoLabel>
            <Text style={styles.title}>Fotografa il piatto</Text>
            <Text style={styles.desc}>
              L’AI stima nome, ingredienti visibili, porzione in grammi e macro. Potrai correggere ogni valore con slider prima di salvare.
            </Text>
          </SurfaceCard>
        )}

        {needsKey ? (
          <SurfaceCard style={styles.warnCard}>
            <MonoLabel color={colors.warning}>API KEY NON CONFIGURATA</MonoLabel>
            <Text style={styles.warnText}>
              Configura la tua API Key Gemini o OpenAI in Impostazioni (salvata in SecureStore). Oppure testa il flusso con una simulazione locale.
            </Text>
            <View style={styles.warnBtns}>
              <TactileButton
                label="Impostazioni"
                compact
                variant="surface"
                icon={<Settings size={15} color={colors.textPrimary} />}
                onPress={() => nav.navigate('Settings')}
                style={{ flex: 1 }}
              />
              <TactileButton
                label="Simulazione"
                compact
                onPress={() => applyScanned(getSimulatedFoodResult())}
                style={{ flex: 1 }}
              />
            </View>
          </SurfaceCard>
        ) : null}

        {!result ? (
          <View style={styles.btnCol}>
            <TactileButton
              label={loading ? 'Analisi piatto in corso...' : 'Scatta Foto Piatto'}
              loading={loading}
              icon={<Camera size={18} color={colors.onAccent} />}
              onPress={takePhoto}
            />
            <TactileButton
              label="Scegli dalla Galleria"
              variant="surface"
              disabled={loading}
              icon={<ImagePlus size={18} color={colors.textPrimary} />}
              onPress={pickGallery}
            />
            <TactileButton
              label="Prova con piatto simulato"
              variant="ghost"
              disabled={loading}
              onPress={() => applyScanned(getSimulatedFoodResult())}
            />
          </View>
        ) : (
          <SurfaceCard accented style={styles.card}>
            <View style={styles.confRow}>
              <MonoLabel color={colors.accent}>
                {result.isSimulation ? 'SIMULAZIONE LOCALE' : 'STIMA AI'} · CONFIDENZA {result.confidence}%
              </MonoLabel>
            </View>

            <View style={styles.field}>
              <MonoLabel>NOME PIATTO</MonoLabel>
              <TextInput
                style={styles.input}
                value={dishName}
                onChangeText={setDishName}
              />
            </View>

            {result.ingredients.length > 0 ? (
              <View style={styles.ingBox}>
                <MonoLabel>INGREDIENTI RILEVATI</MonoLabel>
                <Text style={styles.ingText}>{result.ingredients.join(' · ')}</Text>
              </View>
            ) : null}

            <View style={styles.sliderBox}>
              <View style={styles.sliderTop}>
                <Text style={styles.sliderLabel}>Adatta porzione</Text>
                <Text style={styles.sliderVal}>
                  {Math.round(portionScale * 100)}% ({Math.round((baseResult?.portionGrams ?? 250) * portionScale)}g)
                </Text>
              </View>
              <Slider
                minimumValue={0.5}
                maximumValue={2.0}
                step={0.05}
                value={portionScale}
                onValueChange={handleScaleChange}
                minimumTrackTintColor={colors.accent}
                maximumTrackTintColor={colors.surface3}
                thumbTintColor={colors.accent}
              />
            </View>

            <View style={styles.twoCol}>
              <View style={[styles.field, styles.flex1]}>
                <MonoLabel>KCAL</MonoLabel>
                <TextInput
                  style={[styles.input, typography.tabular]}
                  keyboardType="numeric"
                  value={calories}
                  onChangeText={setCalories}
                />
              </View>
              <View style={[styles.field, styles.flex1]}>
                <MonoLabel>PROTEINE (G)</MonoLabel>
                <TextInput
                  style={[styles.input, typography.tabular]}
                  keyboardType="decimal-pad"
                  value={proteinG}
                  onChangeText={setProteinG}
                />
              </View>
            </View>
            <View style={styles.twoCol}>
              <View style={[styles.field, styles.flex1]}>
                <MonoLabel>CARBOIDRATI (G)</MonoLabel>
                <TextInput
                  style={[styles.input, typography.tabular]}
                  keyboardType="decimal-pad"
                  value={carbsG}
                  onChangeText={setCarbsG}
                />
              </View>
              <View style={[styles.field, styles.flex1]}>
                <MonoLabel>GRASSI (G)</MonoLabel>
                <TextInput
                  style={[styles.input, typography.tabular]}
                  keyboardType="decimal-pad"
                  value={fatG}
                  onChangeText={setFatG}
                />
              </View>
            </View>

            <MonoLabel>PASTO</MonoLabel>
            <View style={styles.chipRow}>
              {MEALS.map((m) => (
                <ChipFilter
                  key={m.type}
                  label={m.label}
                  active={mealType === m.type}
                  onPress={() => setMealType(m.type)}
                />
              ))}
            </View>

            {result.notes ? <Text style={styles.noteText}>{result.notes}</Text> : null}

            <TactileButton
              label="Conferma e Salva nel Diario"
              icon={<CheckCircle2 size={18} color={colors.onAccent} />}
              onPress={handleSave}
            />
            <TactileButton
              label="Scatta un’altra foto"
              variant="ghost"
              compact
              onPress={() => setResult(null)}
            />
          </SurfaceCard>
        )}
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
    gap: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  heroCard: {
    gap: spacing.sm,
  },
  title: {
    ...typography.title,
  },
  desc: {
    ...typography.caption,
  },
  previewWrap: {
    height: 220,
    borderRadius: radii.card,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.imageOutline,
  },
  previewImg: {
    width: '100%',
    height: '100%',
  },
  warnCard: {
    borderColor: 'rgba(245, 158, 11, 0.45)',
    backgroundColor: colors.warningMuted,
    gap: spacing.sm,
  },
  warnText: {
    fontSize: 13,
    color: colors.textPrimary,
    lineHeight: 19,
  },
  warnBtns: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  btnCol: {
    gap: spacing.md,
  },
  card: {
    gap: spacing.md,
  },
  confRow: {
    flexDirection: 'row',
    alignItems: 'center',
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
  ingBox: {
    backgroundColor: colors.bg,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 4,
  },
  ingText: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 19,
  },
  sliderBox: {
    gap: 2,
  },
  sliderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sliderLabel: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  sliderVal: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.accent,
    fontVariant: ['tabular-nums'],
  },
  twoCol: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flex1: {
    flex: 1,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  noteText: {
    fontSize: 12,
    color: colors.textMuted,
    lineHeight: 18,
  },
});
