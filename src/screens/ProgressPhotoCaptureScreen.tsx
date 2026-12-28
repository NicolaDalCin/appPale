import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import Slider from '@react-native-community/slider';
import { Camera, Grid3x3, Layers, RefreshCw } from 'lucide-react-native';
import { getServices } from '../services';
import type { PhotoPose, ProgressPhoto } from '../types/models';
import { toLocalDateString } from '../utils/exifDate';
import { createId } from '../utils/id';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { TactileButton } from '../components/ui/TactileButton';
import { ChipFilter } from '../components/ui/ChipFilter';
import { MonoLabel } from '../components/ui/MonoLabel';
import { useToast } from '../components/ui/Toast';
import type { RootStackParamList } from '../navigation/types';

type RouteT = RouteProp<RootStackParamList, 'ProgressPhotoCapture'>;

export function ProgressPhotoCaptureScreen() {
  const route = useRoute<RouteT>();
  const nav = useNavigation();
  const { showToast } = useToast();
  const cameraRef = useRef<CameraView | null>(null);
  const [permission, requestPermission] = useCameraPermissions();

  const [pose, setPose] = useState<PhotoPose>(route.params?.initialPose ?? 'front');
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [showGrid, setShowGrid] = useState(true);
  const [ghostOpacity, setGhostOpacity] = useState(0.32);
  const [ghostPhoto, setGhostPhoto] = useState<ProgressPhoto | null>(null);
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    getServices()
      .progress.getLatestPhotoForPose(pose)
      .then(setGhostPhoto)
      .catch(() => {});
  }, [pose]);

  const handleCapture = async () => {
    if (!cameraRef.current || capturing) return;
    setCapturing(true);
    try {
      const result = await cameraRef.current.takePictureAsync({ quality: 0.85 });
      if (!result?.uri) return;
      const svc = getServices();
      const id = createId('photo');
      const localUri = await svc.media.savePhoto(result.uri, id);
      const metrics = await svc.progress.listBodyMetrics(1);
      await svc.progress.addPhoto({
        localUri,
        capturedAt: toLocalDateString(),
        weightKg: metrics[0]?.weightKg ?? null,
        pose,
        note: '',
        isPrivate: true,
        dateSource: 'camera',
      });
      showToast({ title: 'Foto salvata', subtitle: `Data: ${toLocalDateString()}` });
      nav.goBack();
    } catch (e) {
      showToast({
        title: 'Errore scatto',
        subtitle: e instanceof Error ? e.message : 'Impossibile scattare la foto.',
        type: 'error',
      });
    } finally {
      setCapturing(false);
    }
  };

  if (!permission) {
    return <View style={styles.safe} />;
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.permSafe}>
        <MonoLabel color={colors.accent}>PERMESSO FOTOCAMERA</MonoLabel>
        <Text style={styles.permTitle}>Serve la fotocamera per le foto progresso</Text>
        <Text style={styles.permDesc}>
          Usa l’overlay fantasma della foto precedente per mantenere la stessa distanza, luce e postura.
        </Text>
        <TactileButton label="Concedi permesso" onPress={requestPermission} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.cameraContainer}>
        <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing={facing} />

        {/* Overlay Fantasma */}
        {ghostPhoto && ghostOpacity > 0.02 ? (
          <Image
            source={{ uri: ghostPhoto.localUri }}
            style={[StyleSheet.absoluteFill, { opacity: ghostOpacity }]}
            resizeMode="cover"
          />
        ) : null}

        {/* Griglia allineamento */}
        {showGrid ? (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <View style={[styles.gridLineV, { left: '33.3%' }]} />
            <View style={[styles.gridLineV, { left: '66.6%' }]} />
            <View style={[styles.gridLineH, { top: '33.3%' }]} />
            <View style={[styles.gridLineH, { top: '66.6%' }]} />
          </View>
        ) : null}

        <View style={styles.topOverlay}>
          <Pressable
            onPress={() => setShowGrid((g) => !g)}
            style={[styles.overlayBtn, showGrid && styles.overlayBtnActive]}
          >
            <Grid3x3 size={18} color={showGrid ? colors.accent : colors.textPrimary} />
          </Pressable>
          <Pressable
            onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
            style={styles.overlayBtn}
          >
            <RefreshCw size={18} color={colors.textPrimary} />
          </Pressable>
        </View>
      </View>

      <View style={styles.controls}>
        <View style={styles.chipRow}>
          <ChipFilter label="Frontale" active={pose === 'front'} onPress={() => setPose('front')} />
          <ChipFilter label="Laterale" active={pose === 'side'} onPress={() => setPose('side')} />
          <ChipFilter label="Schiena" active={pose === 'back'} onPress={() => setPose('back')} />
        </View>

        {ghostPhoto ? (
          <View style={styles.sliderWrap}>
            <View style={styles.sliderLabelRow}>
              <Layers size={14} color={colors.accent} />
              <Text style={styles.sliderLabel}>
                Overlay fantasma ({ghostPhoto.capturedAt}) · {Math.round(ghostOpacity * 100)}%
              </Text>
            </View>
            <Slider
              minimumValue={0}
              maximumValue={0.75}
              step={0.05}
              value={ghostOpacity}
              onValueChange={setGhostOpacity}
              minimumTrackTintColor={colors.accent}
              maximumTrackTintColor={colors.surface3}
              thumbTintColor={colors.accent}
            />
          </View>
        ) : (
          <Text style={styles.noGhostText}>
            Nessuna foto precedente per questa posa: dalla prossima avrai l’overlay fantasma.
          </Text>
        )}

        <TactileButton
          label={capturing ? 'Salvataggio...' : 'Scatta Foto (Solo io · Oggi)'}
          loading={capturing}
          icon={<Camera size={18} color={colors.onAccent} />}
          onPress={handleCapture}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  permSafe: {
    flex: 1,
    backgroundColor: colors.bg,
    padding: spacing.xl,
    justifyContent: 'center',
    gap: spacing.md,
  },
  permTitle: {
    ...typography.title,
  },
  permDesc: {
    ...typography.caption,
  },
  cameraContainer: {
    flex: 1,
    backgroundColor: '#000',
    overflow: 'hidden',
  },
  gridLineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  gridLineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  topOverlay: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    gap: spacing.sm,
  },
  overlayBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.control,
    backgroundColor: colors.overlay,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlayBtnActive: {
    borderColor: colors.accentBorder,
  },
  controls: {
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.surface1,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  chipRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  sliderWrap: {
    gap: 2,
  },
  sliderLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sliderLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  noGhostText: {
    fontSize: 12,
    color: colors.textMuted,
  },
});
