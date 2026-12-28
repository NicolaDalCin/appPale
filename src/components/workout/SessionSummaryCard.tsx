import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import type { Exercise, WorkoutSession } from '../../types/models';
import { formatDurationHuman, formatRelativeItalianDate } from '../../utils/exifDate';
import { colors, radii, spacing, typography } from '../../theme/tokens';
import { SurfaceCard } from '../ui/SurfaceCard';
import { ExerciseThumbnail } from '../exercises/ExerciseThumbnail';

interface SessionSummaryCardProps {
  session: WorkoutSession;
  exerciseMap: Map<string, Exercise>;
  kicker?: string;
  onPressHeader?: () => void;
  maxPreview?: number;
}

export function SessionSummaryCard({
  session,
  exerciseMap,
  kicker,
  onPressHeader,
  maxPreview = 3,
}: SessionSummaryCardProps) {
  const [expanded, setExpanded] = useState(false);

  const groups = useMemo(() => {
    const order: string[] = [];
    const byId = new Map<string, { exerciseId: string; exerciseName: string; setCount: number }>();
    const sourceSets = session.sets.some((s) => s.completed)
      ? session.sets.filter((s) => s.completed)
      : session.sets;

    for (const s of sourceSets) {
      const existing = byId.get(s.exerciseId);
      if (existing) {
        existing.setCount += 1;
      } else {
        order.push(s.exerciseId);
        byId.set(s.exerciseId, {
          exerciseId: s.exerciseId,
          exerciseName: s.exerciseName,
          setCount: 1,
        });
      }
    }
    return order.map((id) => byId.get(id)!);
  }, [session.sets]);

  const visibleGroups = expanded ? groups : groups.slice(0, maxPreview);
  const hiddenCount = Math.max(0, groups.length - maxPreview);
  const dateStr = session.finishedAt ?? session.startedAt;

  return (
    <SurfaceCard style={styles.card}>
      <Pressable
        onPress={onPressHeader}
        disabled={!onPressHeader}
        style={({ pressed }) => [styles.headerBlock, pressed && onPressHeader && { opacity: 0.78 }]}
      >
        {kicker ? <Text style={styles.kicker}>{kicker}</Text> : null}
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>
            {session.name}
          </Text>
          <Text style={styles.date}>{formatRelativeItalianDate(dateStr)}</Text>
          {onPressHeader ? <ChevronRight size={16} color={colors.textMuted} /> : null}
        </View>
        <View style={styles.metaRow}>
          <View style={styles.metaItem}>
            <Text style={styles.metaLbl}>Tempo</Text>
            <Text style={styles.metaVal}>{formatDurationHuman(session.durationSec)}</Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLbl}>Volume</Text>
            <Text style={styles.metaVal}>
              {session.totalVolumeKg.toLocaleString('it-IT', {
                maximumFractionDigits: 1,
              })}{' '}
              kg
            </Text>
          </View>
          {session.gymName ? (
            <View style={styles.gymBadge}>
              <Text style={styles.gymBadgeTxt}>{session.gymName}</Text>
            </View>
          ) : null}
        </View>
      </Pressable>

      {groups.length > 0 ? (
        <View style={styles.exListWrap}>
          <Pressable
            onPress={onPressHeader}
            disabled={!onPressHeader}
            style={({ pressed }) => [styles.exList, pressed && onPressHeader && { opacity: 0.78 }]}
          >
            {visibleGroups.map((g) => (
              <View key={g.exerciseId} style={styles.exRow}>
                <ExerciseThumbnail
                  exercise={exerciseMap.get(g.exerciseId)}
                  size={38}
                  shape="circle"
                />
                <Text style={styles.exText} numberOfLines={1}>
                  <Text style={styles.exCount}>{g.setCount} serie </Text>
                  {g.exerciseName}
                </Text>
              </View>
            ))}
          </Pressable>

          {hiddenCount > 0 ? (
            <Pressable
              onPress={() => setExpanded((e) => !e)}
              style={styles.moreBtn}
              hitSlop={6}
            >
              <Text style={styles.moreText}>
                {expanded
                  ? 'Mostra meno'
                  : `Vedi altri ${hiddenCount} eserciz${hiddenCount === 1 ? 'io' : 'i'}`}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
  },
  headerBlock: {
    gap: spacing.xs + 2,
  },
  kicker: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.accent,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs + 2,
  },
  title: {
    ...typography.title,
    fontSize: 18,
    flex: 1,
  },
  date: {
    fontSize: 12,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.xl,
    marginTop: 2,
  },
  metaItem: {
    gap: 1,
  },
  metaLbl: {
    fontSize: 11,
    color: colors.textMuted,
  },
  metaVal: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  gymBadge: {
    marginLeft: 'auto',
    backgroundColor: colors.secondaryMuted,
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  gymBadgeTxt: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.secondary,
  },
  exListWrap: {
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  exList: {
    gap: spacing.sm,
  },
  exRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  exText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    color: colors.textPrimary,
  },
  exCount: {
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  moreBtn: {
    paddingVertical: 4,
    alignItems: 'center',
  },
  moreText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.secondary,
  },
});
