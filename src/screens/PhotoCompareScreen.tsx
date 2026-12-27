import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getServices } from '../services';
import type { ProgressPhoto } from '../types/models';
import {
  daysBetween,
  formatItalianDate,
  sortPhotosByCapturedDate,
} from '../utils/exifDate';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { ChipFilter } from '../components/ui/ChipFilter';
import { MonoLabel } from '../components/ui/MonoLabel';

export function PhotoCompareScreen() {
  const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
  const [firstId, setFirstId] = useState<string>('');
  const [secondId, setSecondId] = useState<string>('');

  useEffect(() => {
    getServices()
      .progress.listPhotos('all')
      .then((list) => {
        // Ordinamento cronologico crescente rigoroso per captured_at
        const ordered = sortPhotosByCapturedDate(list, 'asc');
        setPhotos(ordered);
        if (ordered.length >= 2) {
          setFirstId(ordered[0].id);
          setSecondId(ordered[ordered.length - 1].id);
        }
      })
      .catch(() => {});
  }, []);

  const pair = useMemo(() => {
    const a = photos.find((p) => p.id === firstId);
    const b = photos.find((p) => p.id === secondId);
    if (!a || !b) return null;
    // Assicura sempre Prima <= Dopo in base alla data reale capturedAt
    return sortPhotosByCapturedDate([a, b], 'asc') as [ProgressPhoto, ProgressPhoto];
  }, [photos, firstId, secondId]);

  const diffDays = pair ? daysBetween(pair[0].capturedAt, pair[1].capturedAt) : 0;
  const weightDiff =
    pair && pair[0].weightKg != null && pair[1].weightKg != null
      ? pair[1].weightKg - pair[0].weightKg
      : null;

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        {pair ? (
          <>
            <SurfaceCard accented style={styles.statsCard}>
              <MonoLabel color={colors.accent}>CONFRONTO CRONOLOGICO REALE</MonoLabel>
              <View style={styles.statsRow}>
                <View>
                  <Text style={styles.statVal}>{diffDays} gg</Text>
                  <Text style={styles.statSub}>Intervallo trascorso</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.statVal, { color: colors.secondary }]}>
                    {weightDiff != null ? `${weightDiff >= 0 ? '+' : ''}${weightDiff.toFixed(1)} kg` : 'n/d'}
                  </Text>
                  <Text style={styles.statSub}>Variazione peso</Text>
                </View>
              </View>
            </SurfaceCard>

            <View style={styles.compareRow}>
              <View style={styles.col}>
                <MonoLabel>PRIMA</MonoLabel>
                <Image source={{ uri: pair[0].localUri }} style={styles.img} resizeMode="cover" />
                <Text style={styles.date}>{formatItalianDate(pair[0].capturedAt)}</Text>
                <Text style={styles.weight}>
                  {pair[0].weightKg != null ? `${pair[0].weightKg} kg` : 'Peso n/d'}
                </Text>
              </View>
              <View style={styles.col}>
                <MonoLabel color={colors.accent}>DOPO</MonoLabel>
                <Image source={{ uri: pair[1].localUri }} style={styles.img} resizeMode="cover" />
                <Text style={styles.date}>{formatItalianDate(pair[1].capturedAt)}</Text>
                <Text style={styles.weight}>
                  {pair[1].weightKg != null ? `${pair[1].weightKg} kg` : 'Peso n/d'}
                </Text>
              </View>
            </View>
          </>
        ) : (
          <Text style={styles.muted}>Servono almeno 2 foto per il confronto Prima/Dopo.</Text>
        )}

        <SurfaceCard style={styles.selectorCard}>
          <MonoLabel>SELEZIONA FOTO A</MonoLabel>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {photos.map((p) => (
              <ChipFilter
                key={`a_${p.id}`}
                label={`${formatItalianDate(p.capturedAt)}${p.weightKg ? ` (${p.weightKg}kg)` : ''}`}
                active={firstId === p.id}
                onPress={() => setFirstId(p.id)}
              />
            ))}
          </ScrollView>

          <MonoLabel style={{ marginTop: spacing.sm }}>SELEZIONA FOTO B</MonoLabel>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {photos.map((p) => (
              <ChipFilter
                key={`b_${p.id}`}
                label={`${formatItalianDate(p.capturedAt)}${p.weightKg ? ` (${p.weightKg}kg)` : ''}`}
                active={secondId === p.id}
                onPress={() => setSecondId(p.id)}
                tone="secondary"
              />
            ))}
          </ScrollView>
        </SurfaceCard>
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
  statsCard: {
    gap: spacing.sm,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statVal: {
    ...typography.metricValue,
    fontSize: 26,
  },
  statSub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  compareRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  col: {
    flex: 1,
    gap: 6,
  },
  img: {
    width: '100%',
    height: 290,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.imageOutline,
    backgroundColor: colors.surface1,
  },
  date: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  weight: {
    fontSize: 12,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  selectorCard: {
    gap: spacing.sm,
  },
  chipRow: {
    gap: spacing.sm,
  },
  muted: {
    color: colors.textSecondary,
  },
});
