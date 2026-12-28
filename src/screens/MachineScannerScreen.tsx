import React, { useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as ImagePicker from 'expo-image-picker';
import { Camera, ImagePlus, ScanLine, Settings } from 'lucide-react-native';
import { getServices } from '../services';
import {
  analyzeMachineImage,
  getSimulatedMachineResult,
} from '../services/ai/visionService';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { MonoLabel } from '../components/ui/MonoLabel';
import { useToast } from '../components/ui/Toast';
import type { RootStackParamList } from '../navigation/types';

type NavT = NativeStackNavigationProp<RootStackParamList>;

export function MachineScannerScreen() {
  const nav = useNavigation<NavT>();
  const { showToast } = useToast();
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [needsKey, setNeedsKey] = useState(false);

  const processAsset = async (asset: ImagePicker.ImagePickerAsset) => {
    setPreviewUri(asset.uri);
    setNeedsKey(false);
    setLoading(true);
    try {
      const svc = getServices();
      const base64 = asset.base64 ?? (await svc.media.readAsBase64(asset.uri));
      const catalog = await svc.exercises.search({ limit: 350 });
      const result = await analyzeMachineImage(base64, asset.mimeType ?? 'image/jpeg', catalog);
      nav.replace('BiomechanicsLab', {
        scannedDraft: result,
        imageUri: asset.uri,
        exerciseId: result.matchedExerciseId ?? undefined,
        exerciseName: result.matchedExerciseName,
      });
    } catch (e) {
      if (e instanceof Error && e.message === 'API_KEY_MISSING') {
        setNeedsKey(true);
      } else {
        showToast({
          title: 'Errore analisi AI',
          subtitle: e instanceof Error ? e.message : 'Impossibile analizzare la foto.',
          type: 'error',
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const capturePhoto = async () => {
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
    if (!res.canceled && res.assets[0]) {
      processAsset(res.assets[0]);
    }
  };

  const pickPhoto = async () => {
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
    if (!res.canceled && res.assets[0]) {
      processAsset(res.assets[0]);
    }
  };

  const runSimulation = () => {
    const sim = getSimulatedMachineResult();
    nav.replace('BiomechanicsLab', {
      scannedDraft: sim,
      imageUri: previewUri ?? undefined,
      exerciseId: sim.matchedExerciseId ?? undefined,
      exerciseName: sim.matchedExerciseName,
    });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <SurfaceCard style={styles.heroCard}>
          <View style={styles.iconBox}>
            <ScanLine size={28} color={colors.accent} />
          </View>
          <MonoLabel color={colors.accent}>SCANNER BIOMECCANICO AI</MonoLabel>
          <Text style={styles.title}>Inquadra il macchinario di profilo</Text>
          <Text style={styles.desc}>
            Per la migliore stima di L_load, L_effort e angoli di ROM, scatta lateralmente mostrando fulcro, pacco dischi/cavo e impugnatura.
          </Text>
        </SurfaceCard>

        {previewUri ? (
          <View style={styles.previewWrap}>
            <Image source={{ uri: previewUri }} style={styles.previewImg} resizeMode="cover" />
          </View>
        ) : null}

        {needsKey ? (
          <SurfaceCard style={styles.warnCard}>
            <MonoLabel color={colors.warning}>API KEY NON CONFIGURATA</MonoLabel>
            <Text style={styles.warnText}>
              Inserisci la tua chiave Gemini (gratuita da AI Studio) o OpenAI in Impostazioni per analizzare foto reali. In alternativa puoi provare il laboratorio con una simulazione locale.
            </Text>
            <View style={styles.warnBtns}>
              <TactileButton
                label="Apri Impostazioni"
                compact
                variant="surface"
                icon={<Settings size={15} color={colors.textPrimary} />}
                onPress={() => nav.navigate('Settings')}
                style={{ flex: 1 }}
              />
              <TactileButton
                label="Usa simulazione"
                compact
                onPress={runSimulation}
                style={{ flex: 1 }}
              />
            </View>
          </SurfaceCard>
        ) : null}

        <TactileButton
          label={loading ? 'Analisi geometria leve in corso...' : 'Scatta Foto Laterale'}
          loading={loading}
          icon={<Camera size={18} color={colors.onAccent} />}
          onPress={capturePhoto}
        />
        <TactileButton
          label="Carica dalla Galleria"
          variant="surface"
          disabled={loading}
          icon={<ImagePlus size={18} color={colors.textPrimary} />}
          onPress={pickPhoto}
        />
        <TactileButton
          label="Apri demo simulata nel Lab"
          variant="ghost"
          disabled={loading}
          onPress={runSimulation}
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
  heroCard: {
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: radii.inner,
    backgroundColor: colors.accentMuted,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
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
});
