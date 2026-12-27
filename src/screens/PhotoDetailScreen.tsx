import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Save, Trash2 } from 'lucide-react-native';
import { getServices } from '../services';
import type { PhotoPose, ProgressPhoto } from '../types/models';
import {
  isValidDateString,
  parseLocalDateString,
  toLocalDateString,
} from '../utils/exifDate';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { ChipFilter } from '../components/ui/ChipFilter';
import { MonoLabel } from '../components/ui/MonoLabel';
import type { RootStackParamList } from '../navigation/types';

type RouteT = RouteProp<RootStackParamList, 'PhotoDetail'>;

export function PhotoDetailScreen() {
  const route = useRoute<RouteT>();
  const nav = useNavigation();
  const [photo, setPhoto] = useState<ProgressPhoto | null>(route.params.photo ?? null);
  const [capturedAt, setCapturedAt] = useState(route.params.photo?.capturedAt ?? toLocalDateString());
  const [weight, setWeight] = useState(route.params.photo?.weightKg?.toString() ?? '');
  const [pose, setPose] = useState<PhotoPose>(route.params.photo?.pose ?? 'front');
  const [note, setNote] = useState(route.params.photo?.note ?? '');
  const [isPrivate, setIsPrivate] = useState(route.params.photo?.isPrivate ?? true);
  const [showPicker, setShowPicker] = useState(false);

  useEffect(() => {
    if (photo) return;
    getServices()
      .progress.getPhotoById(route.params.photoId)
      .then((loaded) => {
        if (!loaded) return;
        setPhoto(loaded);
        setCapturedAt(loaded.capturedAt);
        setWeight(loaded.weightKg?.toString() ?? '');
        setPose(loaded.pose);
        setNote(loaded.note);
        setIsPrivate(loaded.isPrivate);
      })
      .catch(() => {});
  }, [route.params.photoId, photo]);

  if (!photo) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={{ padding: spacing.lg }}>
          <Text style={{ color: colors.textSecondary }}>Caricamento foto...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const handleSave = async () => {
    if (!isValidDateString(capturedAt)) {
      Alert.alert('Data non valida', 'Inserisci la data nel formato AAAA-MM-GG.');
      return;
    }
    const w = parseFloat(weight.replace(',', '.'));
    await getServices().progress.updatePhoto(photo.id, {
      capturedAt,
      weightKg: Number.isFinite(w) && w > 0 ? w : null,
      pose,
      note,
      isPrivate,
      dateSource: capturedAt !== photo.capturedAt ? 'manual' : photo.dateSource,
    });
    Alert.alert('Salvato', 'Metadati foto aggiornati.');
    nav.goBack();
  };

  const handleDelete = () => {
    Alert.alert('Elimina foto', 'Vuoi rimuovere definitivamente questa foto dal dispositivo?', [
      { text: 'Annulla', style: 'cancel' },
      {
        text: 'Elimina',
        style: 'destructive',
        onPress: async () => {
          const svc = getServices();
          await svc.media.deletePhoto(photo.localUri);
          await svc.progress.deletePhoto(photo.id);
          nav.goBack();
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Image source={{ uri: photo.localUri }} style={styles.img} resizeMode="cover" />

        <SurfaceCard style={styles.card}>
          <MonoLabel color={colors.accent}>
            ORIGINE DATA: {photo.dateSource.toUpperCase()}
          </MonoLabel>

          <View style={styles.field}>
            <MonoLabel>DATA REALE SCATTO (AAAA-MM-GG)</MonoLabel>
            <View style={styles.dateRow}>
              <TextInput
                style={[styles.input, typography.tabular, { flex: 1 }]}
                value={capturedAt}
                onChangeText={setCapturedAt}
              />
              <TactileButton
                label="Calendario"
                compact
                variant="surface"
                onPress={() => setShowPicker(true)}
              />
            </View>
          </View>

          {showPicker ? (
            <DateTimePicker
              value={parseLocalDateString(capturedAt)}
              mode="date"
              maximumDate={new Date()}
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={(_ev, selected) => {
                setShowPicker(Platform.OS === 'ios');
                if (selected) setCapturedAt(toLocalDateString(selected));
              }}
            />
          ) : null}

          <View style={styles.field}>
            <MonoLabel>PESO CORPOREO (KG)</MonoLabel>
            <TextInput
              style={[styles.input, typography.tabular]}
              keyboardType="decimal-pad"
              value={weight}
              onChangeText={setWeight}
              placeholder="Opzionale"
              placeholderTextColor={colors.textMuted}
            />
          </View>

          <MonoLabel>POSA</MonoLabel>
          <View style={styles.chipRow}>
            <ChipFilter label="Frontale" active={pose === 'front'} onPress={() => setPose('front')} />
            <ChipFilter label="Laterale" active={pose === 'side'} onPress={() => setPose('side')} />
            <ChipFilter label="Schiena" active={pose === 'back'} onPress={() => setPose('back')} />
          </View>

          <View style={styles.field}>
            <MonoLabel>NOTA</MonoLabel>
            <TextInput
              style={styles.input}
              value={note}
              onChangeText={setNote}
              placeholder="Nota opzionale..."
              placeholderTextColor={colors.textMuted}
            />
          </View>

          <View style={styles.toggleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.toggleTitle}>Solo io (privata)</Text>
              <Text style={styles.toggleSub}>Escludi questa foto dalla visibilità amici.</Text>
            </View>
            <Switch
              value={isPrivate}
              onValueChange={setIsPrivate}
              trackColor={{ false: colors.surface3, true: colors.accentMuted }}
              thumbColor={isPrivate ? colors.accent : colors.textMuted}
            />
          </View>
        </SurfaceCard>

        <TactileButton
          label="Salva Modifiche"
          icon={<Save size={17} color={colors.onAccent} />}
          onPress={handleSave}
        />
        <TactileButton
          label="Elimina Foto"
          variant="danger"
          icon={<Trash2 size={16} color={colors.danger} />}
          onPress={handleDelete}
        />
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
  img: {
    width: '100%',
    height: 360,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.imageOutline,
    backgroundColor: colors.surface1,
  },
  card: {
    gap: spacing.md,
  },
  field: {
    gap: spacing.xs,
  },
  dateRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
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
  chipRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  toggleTitle: {
    ...typography.bodyMedium,
  },
  toggleSub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
});
