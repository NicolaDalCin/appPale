import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { Activity, Dumbbell, Trash2 } from 'lucide-react-native';
import { getServices } from '../services';
import {
  EXERCISE_IMAGE_BASE_URL,
  type Exercise,
} from '../types/models';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { MonoLabel } from '../components/ui/MonoLabel';
import type { RootStackParamList } from '../navigation/types';

type RouteT = RouteProp<RootStackParamList, 'ExerciseDetail'>;
type NavT = NativeStackNavigationProp<RootStackParamList>;

export function ExerciseDetailScreen() {
  const route = useRoute<RouteT>();
  const nav = useNavigation<NavT>();
  const [exercise, setExercise] = useState<Exercise | null>(route.params.exercise ?? null);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    if (!exercise) {
      getServices()
        .exercises.getById(route.params.exerciseId)
        .then(setExercise)
        .catch(() => {});
    }
  }, [route.params.exerciseId, exercise]);

  if (!exercise) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.muted}>Caricamento esercizio...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const remoteImageUri =
    !imgError && exercise.images.length > 0
      ? `${EXERCISE_IMAGE_BASE_URL}${exercise.images[0]}`
      : null;

  const handleDeleteCustom = () => {
    Alert.alert('Elimina esercizio', `Eliminare "${exercise.name}"?`, [
      { text: 'Annulla', style: 'cancel' },
      {
        text: 'Elimina',
        style: 'destructive',
        onPress: async () => {
          await getServices().exercises.deleteCustom(exercise.id);
          nav.goBack();
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Immagine esercizio con fallback offline pulito */}
        <View style={styles.mediaBox}>
          {remoteImageUri ? (
            <Image
              source={{ uri: remoteImageUri }}
              style={styles.image}
              resizeMode="cover"
              onError={() => setImgError(true)}
            />
          ) : (
            <View style={styles.fallbackBox}>
              <Dumbbell size={40} color={colors.textMuted} />
              <Text style={styles.fallbackText}>Anteprima immagine offline non in cache</Text>
              <Text style={styles.fallbackSub}>Le istruzioni e i muscoli sono sempre disponibili offline.</Text>
            </View>
          )}
        </View>

        <View style={styles.titleBlock}>
          <MonoLabel color={colors.accent}>
            {(exercise.category || 'STRENGTH').toUpperCase()} · {exercise.level.toUpperCase()}
          </MonoLabel>
          <Text style={styles.title}>{exercise.name}</Text>
        </View>

        <View style={styles.metaGrid}>
          <SurfaceCard style={styles.metaTile}>
            <MonoLabel>ATTREZZATURA</MonoLabel>
            <Text style={styles.metaVal}>{exercise.equipment ?? 'body only'}</Text>
          </SurfaceCard>
          <SurfaceCard style={styles.metaTile}>
            <MonoLabel>MECCANICA</MonoLabel>
            <Text style={styles.metaVal}>{exercise.mechanic ?? 'n/d'}</Text>
          </SurfaceCard>
          <SurfaceCard style={styles.metaTile}>
            <MonoLabel>FORZA</MonoLabel>
            <Text style={styles.metaVal}>{exercise.force ?? 'n/d'}</Text>
          </SurfaceCard>
        </View>

        <SurfaceCard style={styles.card}>
          <MonoLabel color={colors.accent}>MUSCOLI PRIMARI</MonoLabel>
          <View style={styles.tagWrap}>
            {exercise.primaryMuscles.map((m) => (
              <View key={m} style={[styles.tag, styles.tagPrimary]}>
                <Text style={[styles.tagText, { color: colors.accent }]}>{m}</Text>
              </View>
            ))}
          </View>

          {exercise.secondaryMuscles.length > 0 ? (
            <>
              <MonoLabel style={{ marginTop: spacing.sm }}>MUSCOLI SECONDARI</MonoLabel>
              <View style={styles.tagWrap}>
                {exercise.secondaryMuscles.map((m) => (
                  <View key={m} style={styles.tag}>
                    <Text style={styles.tagText}>{m}</Text>
                  </View>
                ))}
              </View>
            </>
          ) : null}
        </SurfaceCard>

        <SurfaceCard style={styles.card}>
          <MonoLabel>ISTRUZIONI PASSO-PASSO</MonoLabel>
          {exercise.instructions.length === 0 ? (
            <Text style={styles.muted}>Nessuna istruzione inserita.</Text>
          ) : (
            exercise.instructions.map((step, idx) => (
              <View key={idx} style={styles.stepRow}>
                <View style={styles.stepBadge}>
                  <Text style={styles.stepNum}>{idx + 1}</Text>
                </View>
                <Text style={styles.stepText}>{step}</Text>
              </View>
            ))
          )}
        </SurfaceCard>

        <TactileButton
          label="Analizza Curva Biomeccanica"
          icon={<Activity size={17} color={colors.onAccent} />}
          onPress={() =>
            nav.navigate('BiomechanicsLab', {
              exerciseId: exercise.id,
              exerciseName: exercise.name,
            })
          }
        />

        {exercise.isCustom ? (
          <TactileButton
            label="Elimina esercizio personalizzato"
            variant="danger"
            icon={<Trash2 size={16} color={colors.danger} />}
            onPress={handleDeleteCustom}
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  mediaBox: {
    height: 210,
    borderRadius: radii.card,
    overflow: 'hidden',
    backgroundColor: colors.surface1,
    borderWidth: 1,
    borderColor: colors.imageOutline,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  fallbackBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.lg,
  },
  fallbackText: {
    ...typography.bodyMedium,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  fallbackSub: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
  },
  titleBlock: {
    gap: spacing.xs,
  },
  title: {
    ...typography.title,
    fontSize: 24,
  },
  metaGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  metaTile: {
    flex: 1,
    padding: spacing.md,
    gap: 4,
  },
  metaVal: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    textTransform: 'capitalize',
  },
  card: {
    gap: spacing.md,
  },
  tagWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tag: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  tagPrimary: {
    backgroundColor: colors.accentMuted,
    borderColor: colors.accentBorder,
  },
  tagText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'capitalize',
  },
  stepRow: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  stepBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.surface3,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  stepNum: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.accent,
    fontVariant: ['tabular-nums'],
  },
  stepText: {
    ...typography.body,
    color: colors.textSecondary,
    flex: 1,
  },
  muted: {
    color: colors.textSecondary,
  },
});
