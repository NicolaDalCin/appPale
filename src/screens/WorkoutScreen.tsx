import React, { useCallback, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  Clock,
  Dumbbell,
  Edit3,
  Play,
  Plus,
  Trash2,
} from 'lucide-react-native';
import { getServices } from '../services';
import type { Exercise, WorkoutSession, WorkoutTemplate } from '../types/models';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { SectionHeader } from '../components/ui/SectionHeader';
import { EmptyState } from '../components/ui/EmptyState';
import { SessionSummaryCard } from '../components/workout/SessionSummaryCard';
import { useConfirm } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import type { RootStackParamList } from '../navigation/types';

type RootNav = NativeStackNavigationProp<RootStackParamList>;

export function WorkoutScreen() {
  const nav = useNavigation<RootNav>();
  const { confirm } = useConfirm();
  const { showToast } = useToast();
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [recentSessions, setRecentSessions] = useState<WorkoutSession[]>([]);
  const [activeSession, setActiveSession] = useState<WorkoutSession | null>(null);
  const [exerciseMap, setExerciseMap] = useState<Map<string, Exercise>>(new Map());

  const load = useCallback(async () => {
    const svc = getServices();
    const [tpls, recent, active, catalog] = await Promise.all([
      svc.workouts.listTemplates(),
      svc.workouts.listRecentSessions(8),
      svc.workouts.getActiveSession(),
      svc.exercises.search({ limit: 1200 }),
    ]);
    const map = new Map<string, Exercise>();
    for (const e of catalog) map.set(e.id, e);
    setTemplates(tpls);
    setRecentSessions(recent);
    setActiveSession(active);
    setExerciseMap(map);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load])
  );

  const startFromTemplate = async (tpl?: WorkoutTemplate | null) => {
    const svc = getServices();
    if (activeSession) {
      nav.navigate('ActiveWorkout', { sessionId: activeSession.id });
      return;
    }
    const created = await svc.workouts.startSession(tpl);
    nav.navigate('ActiveWorkout', { sessionId: created.id });
  };

  const handleDeleteTemplate = async (tpl: WorkoutTemplate) => {
    const ok = await confirm({
      title: 'Elimina scheda',
      message: `Vuoi eliminare "${tpl.name}"?`,
      confirmLabel: 'Elimina',
      destructive: true,
    });
    if (!ok) return;
    await getServices().workouts.deleteTemplate(tpl.id);
    showToast({ title: 'Scheda eliminata', type: 'info' });
    load();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>Allenamento</Text>
          <TactileButton
            label="Nuova scheda"
            compact
            variant="surface"
            icon={<Plus size={16} color={colors.textPrimary} />}
            onPress={() => nav.navigate('TemplateEditor')}
          />
        </View>

        {activeSession ? (
          <SurfaceCard accented style={styles.activeBanner}>
            <Text style={styles.activeKicker}>Sessione in corso</Text>
            <Text style={styles.activeTitle}>{activeSession.name}</Text>
            <Text style={styles.activeMeta}>
              {activeSession.sets.filter((s) => s.completed).length} / {activeSession.sets.length} serie completate
            </Text>
            <TactileButton
              label="Riprendi Sessione"
              onPress={() => nav.navigate('ActiveWorkout', { sessionId: activeSession.id })}
              icon={<Play size={16} color={colors.onAccent} fill={colors.onAccent} />}
            />
          </SurfaceCard>
        ) : (
          <TactileButton
            label="Inizia Allenamento Libero"
            onPress={() => startFromTemplate(null)}
            icon={<Play size={17} color={colors.onAccent} fill={colors.onAccent} />}
          />
        )}

        <View style={styles.section}>
          <SectionHeader title={`Le tue schede (${templates.length})`} />
          {templates.length === 0 ? (
            <EmptyState
              icon={<Dumbbell size={22} color={colors.textSecondary} />}
              title="Nessuna scheda salvata"
              description="Crea la tua prima scheda scegliendo gli esercizi dal database offline."
              actionLabel="Crea scheda"
              onAction={() => nav.navigate('TemplateEditor')}
            />
          ) : (
            templates.map((tpl) => (
              <SurfaceCard key={tpl.id} style={styles.tplCard}>
                <View style={styles.tplTop}>
                  <View style={styles.tplInfo}>
                    <Text style={styles.tplName}>{tpl.name}</Text>
                    <Text style={styles.tplDesc} numberOfLines={2}>
                      {tpl.description || `${tpl.exercises.length} esercizi configurati`}
                    </Text>
                  </View>
                  <View style={styles.tplActions}>
                    <Pressable
                      onPress={() => nav.navigate('TemplateEditor', { templateId: tpl.id })}
                      style={styles.smallIconBtn}
                      accessibilityLabel="Modifica scheda"
                    >
                      <Edit3 size={16} color={colors.textSecondary} />
                    </Pressable>
                    <Pressable
                      onPress={() => handleDeleteTemplate(tpl)}
                      style={styles.smallIconBtn}
                      accessibilityLabel="Elimina scheda"
                    >
                      <Trash2 size={16} color={colors.danger} />
                    </Pressable>
                  </View>
                </View>

                <View style={styles.exPreviewList}>
                  {tpl.exercises.slice(0, 4).map((ex) => (
                    <Text key={ex.id} style={styles.exPreviewText} numberOfLines={1}>
                      • {ex.exerciseName} <Text style={styles.exPreviewMeta}>({ex.targetSets}×{ex.targetReps})</Text>
                    </Text>
                  ))}
                  {tpl.exercises.length > 4 ? (
                    <Text style={styles.exPreviewMeta}>+ altri {tpl.exercises.length - 4} esercizi</Text>
                  ) : null}
                </View>

                <View style={styles.tplFooter}>
                  <View style={styles.timeRow}>
                    <Clock size={14} color={colors.textMuted} />
                    <Text style={styles.timeText}>~{tpl.estimatedMinutes} min · {tpl.exercises.length} es.</Text>
                  </View>
                  <TactileButton
                    label="Avvia"
                    compact
                    variant="surface"
                    icon={<Play size={14} color={colors.accent} fill={colors.accent} />}
                    onPress={() => startFromTemplate(tpl)}
                  />
                </View>
              </SurfaceCard>
            ))
          )}
        </View>

        <View style={styles.section}>
          <SectionHeader title="Sessioni recenti" />
          {recentSessions.length === 0 ? (
            <EmptyState
              icon={<Clock size={22} color={colors.textSecondary} />}
              title="Nessuna sessione completata"
              description="Completa il tuo primo allenamento per sbloccare i suggerimenti di carico precedente e i grafici volume."
            />
          ) : (
            recentSessions.map((sess) => (
              <SessionSummaryCard
                key={sess.id}
                session={sess}
                exerciseMap={exerciseMap}
                onPressHeader={() =>
                  nav.navigate('WorkoutDetail', { sessionId: sess.id, session: sess })
                }
              />
            ))
          )}
        </View>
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
    gap: spacing.xl,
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
  activeBanner: {
    gap: spacing.sm,
  },
  activeKicker: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.accent,
  },
  activeTitle: {
    ...typography.title,
  },
  activeMeta: {
    ...typography.caption,
    fontVariant: ['tabular-nums'],
  },
  section: {
    gap: spacing.md,
  },
  tplCard: {
    gap: spacing.md,
  },
  tplTop: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  tplInfo: {
    flex: 1,
    gap: spacing.xxs,
  },
  tplName: {
    ...typography.section,
    fontSize: 17,
  },
  tplDesc: {
    ...typography.caption,
  },
  tplActions: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  smallIconBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.inner,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exPreviewList: {
    gap: 4,
    backgroundColor: colors.bg,
    borderRadius: radii.inner,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  exPreviewText: {
    fontSize: 13,
    color: colors.textPrimary,
  },
  exPreviewMeta: {
    fontSize: 12,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  tplFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timeText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  historyLeft: {
    flex: 1,
    gap: 2,
  },
  historyName: {
    ...typography.bodyMedium,
  },
  historyDate: {
    fontSize: 12,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  historyRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  historyVol: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.accent,
    fontVariant: ['tabular-nums'],
  },
  historyDur: {
    fontSize: 12,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
});
