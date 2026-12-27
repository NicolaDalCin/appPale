import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as ImagePicker from 'expo-image-picker';
import DateTimePicker from '@react-native-community/datetimepicker';
import {
  Ban,
  Calendar,
  Camera,
  Check,
  ChevronRight,
  Columns2,
  Copy,
  ImagePlus,
  Lock,
  PieChart,
  Plus,
  Shield,
  UserPlus,
  Users,
  X,
} from 'lucide-react-native';
import { getServices } from '../services';
import type {
  BodyMetric,
  FriendRelation,
  PhotoPose,
  PrivacySettings,
  ProgressPhoto,
  SocialFeedItem,
  UserProfile,
  WorkoutStats,
} from '../types/models';
import {
  extractDateFromExif,
  formatItalianDate,
  formatShortDate,
  isValidDateString,
  parseLocalDateString,
  sortPhotosByCapturedDate,
  toLocalDateString,
} from '../utils/exifDate';
import { createId } from '../utils/id';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { TactileButton } from '../components/ui/TactileButton';
import { ChipFilter } from '../components/ui/ChipFilter';
import { MonoLabel } from '../components/ui/MonoLabel';
import { SectionHeader } from '../components/ui/SectionHeader';
import { EmptyState } from '../components/ui/EmptyState';
import { TrendLineChart } from '../components/charts/TrendLineChart';
import type { RootStackParamList } from '../navigation/types';

type RootNav = NativeStackNavigationProp<RootStackParamList>;

const POSE_LABELS: Record<PhotoPose, string> = {
  front: 'Frontale',
  side: 'Laterale',
  back: 'Schiena',
};

export function ProgressSocialScreen() {
  const nav = useNavigation<RootNav>();
  const [subTab, setSubTab] = useState<'progress' | 'social'>('progress');

  // Progress state
  const [metrics, setMetrics] = useState<BodyMetric[]>([]);
  const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
  const [poseFilter, setPoseFilter] = useState<PhotoPose | 'all'>('all');
  const [workoutStats, setWorkoutStats] = useState<WorkoutStats>({
    streakDays: 0,
    sessionsThisWeek: 0,
    totalSessions: 0,
    volumeThisWeekKg: 0,
    weeklySeries: [],
  });

  // Body metric modal
  const [metricModalOpen, setMetricModalOpen] = useState(false);
  const [metricDate, setMetricDate] = useState(toLocalDateString());
  const [weightInput, setWeightInput] = useState('');
  const [waistInput, setWaistInput] = useState('');
  const [chestInput, setChestInput] = useState('');
  const [armInput, setArmInput] = useState('');
  const [thighInput, setThighInput] = useState('');

  // Gallery EXIF import confirmation modal (sempre mostrato prima di salvare!)
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [pendingUri, setPendingUri] = useState<string | null>(null);
  const [pendingDate, setPendingDate] = useState(toLocalDateString());
  const [pendingDateSource, setPendingDateSource] = useState<'exif' | 'manual'>('manual');
  const [showNativeDatePicker, setShowNativeDatePicker] = useState(false);
  const [pendingWeight, setPendingWeight] = useState('');
  const [pendingPose, setPendingPose] = useState<PhotoPose>('front');
  const [pendingNote, setPendingNote] = useState('');
  const [pendingPrivate, setPendingPrivate] = useState(true);

  // Social state
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privacy, setPrivacy] = useState<PrivacySettings>({
    shareWorkouts: false,
    shareNutrition: false,
    shareProgressPhotos: false,
  });
  const [friends, setFriends] = useState<FriendRelation[]>([]);
  const [feed, setFeed] = useState<SocialFeedItem[]>([]);
  const [friendInput, setFriendInput] = useState('');

  const load = useCallback(async () => {
    const svc = getServices();
    const [m, ph, stats, prof, priv, frs, fd] = await Promise.all([
      svc.progress.listBodyMetrics(40),
      svc.progress.listPhotos('all'),
      svc.workouts.getStats(),
      svc.profile.getProfile(),
      svc.social.getPrivacySettings(),
      svc.social.listFriends(),
      svc.social.getFeed(),
    ]);
    setMetrics(m);
    setPhotos(sortPhotosByCapturedDate(ph, 'desc'));
    setWorkoutStats(stats);
    setProfile(prof);
    setPrivacy(priv);
    setFriends(frs);
    setFeed(fd);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load])
  );

  const filteredPhotos = useMemo(
    () => (poseFilter === 'all' ? photos : photos.filter((p) => p.pose === poseFilter)),
    [photos, poseFilter]
  );

  const weightChartPoints = useMemo(
    () =>
      [...metrics]
        .filter((m) => m.weightKg != null)
        .reverse()
        .slice(-10)
        .map((m) => ({
          label: formatShortDate(m.recordedAt),
          value: m.weightKg as number,
        })),
    [metrics]
  );

  const volumeChartPoints = useMemo(
    () =>
      workoutStats.weeklySeries.map((pt) => ({
        label: pt.weekLabel,
        value: pt.volumeKg,
      })),
    [workoutStats.weeklySeries]
  );

  const handleSaveMetric = async () => {
    const parseOpt = (txt: string): number | null => {
      const n = parseFloat(txt.replace(',', '.'));
      return Number.isFinite(n) && n > 0 ? n : null;
    };
    const w = parseOpt(weightInput);
    const waist = parseOpt(waistInput);
    const chest = parseOpt(chestInput);
    const arm = parseOpt(armInput);
    const thigh = parseOpt(thighInput);
    if (w == null && waist == null && chest == null && arm == null && thigh == null) {
      Alert.alert('Dato mancante', 'Inserisci almeno il peso corporeo o una circonferenza.');
      return;
    }
    const safeDate = isValidDateString(metricDate) ? metricDate : toLocalDateString();
    await getServices().progress.saveBodyMetric({
      recordedAt: safeDate,
      weightKg: w,
      waistCm: waist,
      chestCm: chest,
      armCm: arm,
      thighCm: thigh,
      hipsCm: null,
      shouldersCm: null,
      note: '',
    });
    setMetricModalOpen(false);
    setWeightInput('');
    setWaistInput('');
    setChestInput('');
    setArmInput('');
    setThighInput('');
    load();
  };

  // Importazione dalla galleria con lettura EXIF (`exif: true`) e selettore data obbligatorio
  const handleImportFromGallery = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permesso galleria', 'Consenti l’accesso alla galleria per importare foto progresso.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
      exif: true,
    });
    if (res.canceled || !res.assets[0]) return;

    const asset = res.assets[0];
    const exifInfo = extractDateFromExif(asset.exif as Record<string, unknown> | undefined);

    setPendingUri(asset.uri);
    if (exifInfo) {
      setPendingDate(exifInfo.dateString);
      setPendingDateSource('exif');
    } else {
      setPendingDate(toLocalDateString());
      setPendingDateSource('manual');
    }
    setPendingWeight(metrics[0]?.weightKg ? String(metrics[0].weightKg) : '');
    setPendingPose('front');
    setPendingNote('');
    setPendingPrivate(true);
    setImportModalOpen(true);
  };

  const handleConfirmImport = async () => {
    if (!pendingUri) return;
    if (!isValidDateString(pendingDate)) {
      Alert.alert('Data non valida', 'Usa il formato AAAA-MM-GG (es. 2023-07-14) oppure il selettore data.');
      return;
    }
    const svc = getServices();
    const photoId = createId('photo');
    const localUri = await svc.media.savePhoto(pendingUri, photoId);
    const weightVal = parseFloat(pendingWeight.replace(',', '.'));
    await svc.progress.addPhoto({
      localUri,
      capturedAt: pendingDate,
      weightKg: Number.isFinite(weightVal) && weightVal > 0 ? weightVal : null,
      pose: pendingPose,
      note: pendingNote,
      isPrivate: pendingPrivate,
      dateSource: pendingDateSource,
    });
    setImportModalOpen(false);
    setPendingUri(null);
    load();
  };

  const handleTogglePrivacy = async (key: keyof PrivacySettings, value: boolean) => {
    const next = await getServices().social.updatePrivacySettings({ [key]: value });
    setPrivacy(next);
  };

  const handleAddFriend = async () => {
    if (!friendInput.trim()) return;
    try {
      await getServices().social.sendFriendRequest(friendInput);
      setFriendInput('');
      Alert.alert('Richiesta inviata', 'In modalità locale la richiesta viene simulata su SQLite.');
      load();
    } catch (e) {
      Alert.alert('Errore', e instanceof Error ? e.message : 'Richiesta non valida.');
    }
  };

  const handleFriendAction = async (id: string, status: 'accepted' | 'blocked') => {
    await getServices().social.updateFriendStatus(id, status);
    load();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Progressi</Text>
      </View>

      <View style={styles.segment}>
        <Pressable
          onPress={() => setSubTab('progress')}
          style={[styles.segBtn, subTab === 'progress' && styles.segBtnActive]}
        >
          <Text style={[styles.segText, subTab === 'progress' && styles.segTextActive]}>
            Progressi & Foto
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setSubTab('social')}
          style={[styles.segBtn, subTab === 'social' && styles.segBtnActive]}
        >
          <Text style={[styles.segText, subTab === 'social' && styles.segTextActive]}>
            Amici & Privacy
          </Text>
        </Pressable>
      </View>

      {subTab === 'progress' ? (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Azioni foto */}
          <View style={styles.photoActionRow}>
            <TactileButton
              label="Scatta Foto"
              onPress={() => nav.navigate('ProgressPhotoCapture')}
              icon={<Camera size={16} color={colors.onAccent} />}
              style={{ flex: 1 }}
            />
            <TactileButton
              label="Importa Galleria"
              variant="surface"
              onPress={handleImportFromGallery}
              icon={<ImagePlus size={16} color={colors.textPrimary} />}
              style={{ flex: 1 }}
            />
          </View>

          {photos.length >= 2 ? (
            <TactileButton
              label="Confronto Prima / Dopo"
              variant="surface"
              compact
              icon={<Columns2 size={16} color={colors.secondary} />}
              onPress={() => nav.navigate('PhotoCompare')}
            />
          ) : null}

          {/* Accesso diretto al Recap Distretti */}
          <Pressable onPress={() => nav.navigate('MuscleRecap')}>
            <SurfaceCard style={styles.recapLinkCard}>
              <View style={styles.recapLinkIcon}>
                <PieChart size={19} color={colors.accent} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.privacyTitle}>Recap distretti muscolari</Text>
                <Text style={styles.privacySub}>Grafico a torta serie e progressione 1RM</Text>
              </View>
              <ChevronRight size={18} color={colors.textMuted} />
            </SurfaceCard>
          </Pressable>

          {/* Galleria Foto Progresso (ordinata per captured_at) */}
          <View style={styles.section}>
            <SectionHeader title={`Foto progresso (${filteredPhotos.length})`} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              <ChipFilter label="Tutte" active={poseFilter === 'all'} onPress={() => setPoseFilter('all')} />
              {(['front', 'side', 'back'] as PhotoPose[]).map((pose) => (
                <ChipFilter
                  key={pose}
                  label={POSE_LABELS[pose]}
                  active={poseFilter === pose}
                  onPress={() => setPoseFilter(pose)}
                />
              ))}
            </ScrollView>

            {filteredPhotos.length === 0 ? (
              <EmptyState
                icon={<Camera size={22} color={colors.textSecondary} />}
                title="Nessuna foto progresso"
                description="Scatta con overlay fantasma oppure importa foto vecchie (es. 2023): potrai confermare la data reale EXIF."
              />
            ) : (
              <View style={styles.photoGrid}>
                {filteredPhotos.map((ph) => (
                  <Pressable
                    key={ph.id}
                    onPress={() => nav.navigate('PhotoDetail', { photoId: ph.id, photo: ph })}
                    style={styles.photoCard}
                  >
                    <Image source={{ uri: ph.localUri }} style={styles.photoImg} resizeMode="cover" />
                    <View style={styles.photoOverlayTop}>
                      <View style={styles.poseBadge}>
                        <Text style={styles.poseBadgeText}>{POSE_LABELS[ph.pose]}</Text>
                      </View>
                      {ph.isPrivate ? (
                        <View style={styles.lockBadge}>
                          <Lock size={11} color={colors.textPrimary} />
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.photoMeta}>
                      <Text style={styles.photoDate}>{formatItalianDate(ph.capturedAt)}</Text>
                      <Text style={styles.photoSub}>
                        {ph.weightKg != null ? `${ph.weightKg} kg · ` : ''}
                        {ph.dateSource === 'exif' ? 'EXIF' : ph.dateSource === 'camera' ? 'App' : 'Data man.'}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          {/* Grafico Peso Corporeo */}
          <SurfaceCard style={styles.card}>
            <SectionHeader
              title="Peso corporeo (kg)"
              actionLabel="+ Registra"
              onAction={() => setMetricModalOpen(true)}
            />
            {metrics[0]?.weightKg != null ? (
              <Text style={styles.latestWeight}>
                {metrics[0].weightKg.toFixed(1)} <Text style={styles.unitSmall}>kg</Text>
                <Text style={styles.latestDate}> · {formatItalianDate(metrics[0].recordedAt)}</Text>
              </Text>
            ) : null}
            <TrendLineChart
              points={weightChartPoints}
              unit="kg"
              accentColor={colors.accent}
              emptyLabel="Registra il primo peso corporeo per visualizzare il trend."
            />
            {metrics[0] ? (
              <View style={styles.circRow}>
                {metrics[0].waistCm ? <Text style={styles.circChip}>Vita {metrics[0].waistCm}cm</Text> : null}
                {metrics[0].chestCm ? <Text style={styles.circChip}>Petto {metrics[0].chestCm}cm</Text> : null}
                {metrics[0].armCm ? <Text style={styles.circChip}>Braccio {metrics[0].armCm}cm</Text> : null}
                {metrics[0].thighCm ? <Text style={styles.circChip}>Coscia {metrics[0].thighCm}cm</Text> : null}
              </View>
            ) : null}
          </SurfaceCard>

          {/* Grafico Volume Settimanale */}
          <SurfaceCard style={styles.card}>
            <SectionHeader title="Volume settimanale (kg)" />
            <TrendLineChart
              points={volumeChartPoints}
              unit="kg"
              accentColor={colors.secondary}
              emptyLabel="Completa qualche allenamento per il grafico volume."
            />
          </SurfaceCard>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.localBanner}>
            <Users size={15} color={colors.secondary} />
            <Text style={styles.localBannerText}>
              Modalità locale / demo. Pronto per il collegamento a Firebase Auth + Firestore.
            </Text>
          </View>

          {/* Profilo e Codice Amico */}
          {profile ? (
            <SurfaceCard style={styles.card}>
              <MonoLabel color={colors.accent}>IL TUO CODICE PRIVATO</MonoLabel>
              <View style={styles.codeRow}>
                <View>
                  <Text style={styles.profileName}>{profile.displayName}</Text>
                  <Text style={styles.profileUser}>@{profile.username}</Text>
                </View>
                <Pressable
                  onPress={() =>
                    Alert.alert('Codice amico', `Condividi "${profile.friendCode}" con chi conosci.`)
                  }
                  style={styles.codeBadge}
                >
                  <Text style={styles.codeText}>{profile.friendCode}</Text>
                  <Copy size={14} color={colors.accent} />
                </Pressable>
              </View>
            </SurfaceCard>
          ) : null}

          {/* 3 Toggle Privacy Granulari */}
          <SurfaceCard style={styles.card}>
            <View style={styles.titleIconRow}>
              <Shield size={17} color={colors.accent} />
              <Text style={styles.cardTitle}>Controlli Privacy (default privato)</Text>
            </View>
            <PrivacyRow
              title="Condividi Allenamenti"
              subtitle="Mostra agli amici accettati sessioni e volume."
              value={privacy.shareWorkouts}
              onChange={(v) => handleTogglePrivacy('shareWorkouts', v)}
            />
            <PrivacyRow
              title="Condividi Calorie & Macro"
              subtitle="Mostra riepilogo nutrizionale giornaliero."
              value={privacy.shareNutrition}
              onChange={(v) => handleTogglePrivacy('shareNutrition', v)}
            />
            <PrivacyRow
              title="Condividi Foto Progresso"
              subtitle="Le foto marcate 'Solo io' restano comunque nascoste."
              value={privacy.shareProgressPhotos}
              onChange={(v) => handleTogglePrivacy('shareProgressPhotos', v)}
            />
          </SurfaceCard>

          {/* Aggiungi Amico */}
          <SurfaceCard style={styles.card}>
            <MonoLabel>AGGIUNGI AMICO VIA CODICE O @USERNAME</MonoLabel>
            <View style={styles.addFriendRow}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={friendInput}
                onChangeText={setFriendInput}
                placeholder="IRON-XXXX o @username"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
              />
              <TactileButton
                label="Invia"
                compact
                icon={<UserPlus size={15} color={colors.onAccent} />}
                onPress={handleAddFriend}
              />
            </View>
          </SurfaceCard>

          {/* Elenco Amici */}
          <SurfaceCard style={styles.card}>
            <SectionHeader title={`Amici (${friends.length})`} />
            {friends.map((fr) => (
              <View key={fr.id} style={styles.friendRow}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.friendName}>{fr.displayName}</Text>
                  <Text style={styles.friendMeta}>
                    @{fr.username} · {fr.friendCode} · {statusLabel(fr.status)}
                  </Text>
                </View>
                {fr.status === 'pending' && fr.direction === 'incoming' ? (
                  <View style={styles.friendBtns}>
                    <Pressable
                      onPress={() => handleFriendAction(fr.id, 'accepted')}
                      style={styles.acceptBtn}
                      accessibilityLabel="Accetta"
                    >
                      <Check size={16} color={colors.onAccent} />
                    </Pressable>
                    <Pressable
                      onPress={() => handleFriendAction(fr.id, 'blocked')}
                      style={styles.blockBtn}
                      accessibilityLabel="Blocca"
                    >
                      <Ban size={15} color={colors.danger} />
                    </Pressable>
                  </View>
                ) : (
                  <View
                    style={[
                      styles.statusPill,
                      fr.status === 'accepted' && styles.statusPillOk,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusPillText,
                        fr.status === 'accepted' && { color: colors.accent },
                      ]}
                    >
                      {statusLabel(fr.status)}
                    </Text>
                  </View>
                )}
              </View>
            ))}
          </SurfaceCard>

          {/* Feed Amici Autorizzati */}
          <View style={styles.section}>
            <SectionHeader title="Feed amici" />
            {feed.length === 0 ? (
              <EmptyState
                icon={<Users size={20} color={colors.textSecondary} />}
                title="Feed silenzioso"
                description="Le attività degli amici appaiono solo quando sono accettati e abilitano la condivisione."
              />
            ) : (
              feed.map((item) => (
                <SurfaceCard key={item.id} style={styles.feedCard}>
                  <View style={styles.feedTop}>
                    <Text style={styles.feedAuthor}>
                      {item.friendName} <Text style={styles.feedUser}>@{item.friendUsername}</Text>
                    </Text>
                    <MonoLabel color={item.type === 'workout' ? colors.accent : colors.secondary}>
                      {item.type === 'workout' ? 'WORKOUT' : item.type === 'nutrition' ? 'MACRO' : 'FOTO'}
                    </MonoLabel>
                  </View>
                  <Text style={styles.feedTitle}>{item.title}</Text>
                  <Text style={styles.feedSummary}>{item.summary}</Text>
                  {item.type === 'photo' ? (
                    <View style={styles.feedPhotoStub}>
                      <Lock size={16} color={colors.textSecondary} />
                      <Text style={styles.feedPhotoStubText}>Anteprima foto demo (Firebase Storage pronto)</Text>
                    </View>
                  ) : null}
                  <Text style={styles.feedMetaVal}>{item.metaValue}</Text>
                </SurfaceCard>
              ))
            )}
          </View>
        </ScrollView>
      )}

      {/* Modal Registra Peso & Circonferenze */}
      <Modal visible={metricModalOpen} animationType="slide" onRequestClose={() => setMetricModalOpen(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Nuova misurazione</Text>
            <Pressable onPress={() => setMetricModalOpen(false)} style={styles.closeBtn}>
              <X size={20} color={colors.textPrimary} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            <View style={styles.field}>
              <MonoLabel>DATA (AAAA-MM-GG)</MonoLabel>
              <TextInput
                style={[styles.input, typography.tabular]}
                value={metricDate}
                onChangeText={setMetricDate}
              />
            </View>
            <View style={styles.twoCol}>
              <View style={[styles.field, { flex: 1 }]}>
                <MonoLabel>PESO (KG)</MonoLabel>
                <TextInput
                  style={[styles.input, typography.tabular]}
                  keyboardType="decimal-pad"
                  value={weightInput}
                  onChangeText={setWeightInput}
                  placeholder="76.5"
                  placeholderTextColor={colors.textMuted}
                />
              </View>
              <View style={[styles.field, { flex: 1 }]}>
                <MonoLabel>VITA (CM)</MonoLabel>
                <TextInput
                  style={[styles.input, typography.tabular]}
                  keyboardType="decimal-pad"
                  value={waistInput}
                  onChangeText={setWaistInput}
                  placeholder="81"
                  placeholderTextColor={colors.textMuted}
                />
              </View>
            </View>
            <View style={styles.twoCol}>
              <View style={[styles.field, { flex: 1 }]}>
                <MonoLabel>PETTO (CM)</MonoLabel>
                <TextInput
                  style={[styles.input, typography.tabular]}
                  keyboardType="decimal-pad"
                  value={chestInput}
                  onChangeText={setChestInput}
                />
              </View>
              <View style={[styles.field, { flex: 1 }]}>
                <MonoLabel>BRACCIO (CM)</MonoLabel>
                <TextInput
                  style={[styles.input, typography.tabular]}
                  keyboardType="decimal-pad"
                  value={armInput}
                  onChangeText={setArmInput}
                />
              </View>
            </View>
            <View style={styles.field}>
              <MonoLabel>COSCIA (CM)</MonoLabel>
              <TextInput
                style={[styles.input, typography.tabular]}
                keyboardType="decimal-pad"
                value={thighInput}
                onChangeText={setThighInput}
              />
            </View>
            <TactileButton
              label="Salva Misurazione"
              icon={<Plus size={16} color={colors.onAccent} />}
              onPress={handleSaveMetric}
            />
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Modal Importazione Foto Galleria con Conferma Data Reale (EXIF + Date Picker) */}
      <Modal visible={importModalOpen} animationType="slide" onRequestClose={() => setImportModalOpen(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Conferma data reale foto</Text>
            <Pressable onPress={() => setImportModalOpen(false)} style={styles.closeBtn}>
              <X size={20} color={colors.textPrimary} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            {pendingUri ? (
              <Image source={{ uri: pendingUri }} style={styles.importPreview} resizeMode="cover" />
            ) : null}

            <View
              style={[
                styles.exifBadge,
                pendingDateSource === 'exif' ? styles.exifFound : styles.exifMissing,
              ]}
            >
              <Calendar
                size={15}
                color={pendingDateSource === 'exif' ? colors.accent : colors.warning}
              />
              <Text style={styles.exifText}>
                {pendingDateSource === 'exif'
                  ? 'Data letta automaticamente dai metadati EXIF. Verifica o correggi qui sotto.'
                  : 'Nessuna data EXIF trovata. Inserisci la data reale dello scatto (es. 2023-07-14).'}
              </Text>
            </View>

            <View style={styles.field}>
              <MonoLabel>DATA REALE SCATTO (AAAA-MM-GG)</MonoLabel>
              <View style={styles.datePickRow}>
                <TextInput
                  style={[styles.input, typography.tabular, { flex: 1 }]}
                  value={pendingDate}
                  onChangeText={(txt) => {
                    setPendingDate(txt);
                    setPendingDateSource('manual');
                  }}
                  placeholder="2023-07-14"
                  placeholderTextColor={colors.textMuted}
                />
                <TactileButton
                  label="Calendario"
                  compact
                  variant="surface"
                  onPress={() => setShowNativeDatePicker(true)}
                />
              </View>
            </View>

            {showNativeDatePicker ? (
              <DateTimePicker
                value={parseLocalDateString(pendingDate)}
                mode="date"
                maximumDate={new Date()}
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={(_ev, selected) => {
                  setShowNativeDatePicker(Platform.OS === 'ios');
                  if (selected) {
                    setPendingDate(toLocalDateString(selected));
                    setPendingDateSource('manual');
                  }
                }}
              />
            ) : null}

            <View style={styles.twoCol}>
              <View style={[styles.field, { flex: 1 }]}>
                <MonoLabel>PESO IN QUELLA DATA (KG)</MonoLabel>
                <TextInput
                  style={[styles.input, typography.tabular]}
                  keyboardType="decimal-pad"
                  value={pendingWeight}
                  onChangeText={setPendingWeight}
                  placeholder="Opzionale"
                  placeholderTextColor={colors.textMuted}
                />
              </View>
            </View>

            <MonoLabel>POSA</MonoLabel>
            <View style={styles.chipRow}>
              {(['front', 'side', 'back'] as PhotoPose[]).map((pose) => (
                <ChipFilter
                  key={pose}
                  label={POSE_LABELS[pose]}
                  active={pendingPose === pose}
                  onPress={() => setPendingPose(pose)}
                />
              ))}
            </View>

            <View style={styles.field}>
              <MonoLabel>NOTA (OPZIONALE)</MonoLabel>
              <TextInput
                style={styles.input}
                value={pendingNote}
                onChangeText={setPendingNote}
                placeholder="Es. Fine massa 2023..."
                placeholderTextColor={colors.textMuted}
              />
            </View>

            <View style={styles.privacyToggleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.privacyTitle}>Solo io (privata)</Text>
                <Text style={styles.privacySub}>Nascosta agli amici anche se la condivisione è attiva.</Text>
              </View>
              <Switch
                value={pendingPrivate}
                onValueChange={setPendingPrivate}
                trackColor={{ false: colors.surface3, true: colors.accentMuted }}
                thumbColor={pendingPrivate ? colors.accent : colors.textMuted}
              />
            </View>

            <TactileButton label="Archivia Foto alla Data Reale" onPress={handleConfirmImport} />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

function PrivacyRow({
  title,
  subtitle,
  value,
  onChange,
}: {
  title: string;
  subtitle: string;
  value: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <View style={styles.privacyToggleRow}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.privacyTitle}>{title}</Text>
        <Text style={styles.privacySub}>{subtitle}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.surface3, true: colors.accentMuted }}
        thumbColor={value ? colors.accent : colors.textMuted}
      />
    </View>
  );
}

function statusLabel(status: FriendRelation['status']): string {
  switch (status) {
    case 'accepted':
      return 'Accettato';
    case 'pending':
      return 'In attesa';
    case 'blocked':
      return 'Bloccato';
  }
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  title: {
    ...typography.display,
    fontSize: 28,
  },
  segment: {
    flexDirection: 'row',
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    backgroundColor: colors.surface1,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segBtnActive: {
    backgroundColor: colors.surface3,
  },
  segText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  segTextActive: {
    color: colors.textPrimary,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  photoActionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  section: {
    gap: spacing.md,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  photoCard: {
    width: '48.5%',
    backgroundColor: colors.surface1,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.imageOutline,
    overflow: 'hidden',
  },
  photoImg: {
    width: '100%',
    height: 175,
  },
  photoOverlayTop: {
    position: 'absolute',
    top: 8,
    left: 8,
    right: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  poseBadge: {
    backgroundColor: colors.overlay,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  poseBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  lockBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoMeta: {
    padding: spacing.sm,
    gap: 2,
  },
  photoDate: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  photoSub: {
    fontSize: 11,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  card: {
    gap: spacing.md,
  },
  latestWeight: {
    ...typography.display,
    fontSize: 28,
    fontVariant: ['tabular-nums'],
  },
  unitSmall: {
    fontSize: 16,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  latestDate: {
    fontSize: 13,
    color: colors.textMuted,
    fontWeight: '400',
  },
  circRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  circChip: {
    fontSize: 12,
    color: colors.textSecondary,
    backgroundColor: colors.surface2,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    fontVariant: ['tabular-nums'],
  },
  localBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.secondaryMuted,
    borderWidth: 1,
    borderColor: colors.secondaryBorder,
    borderRadius: radii.inner,
    padding: spacing.md,
  },
  localBannerText: {
    fontSize: 12,
    color: colors.textPrimary,
    flex: 1,
  },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  profileName: {
    ...typography.title,
    fontSize: 20,
  },
  profileUser: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  codeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.accentMuted,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    borderRadius: radii.control,
    paddingHorizontal: spacing.md,
    minHeight: 44,
  },
  codeText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.accent,
    fontVariant: ['tabular-nums'],
  },
  titleIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardTitle: {
    ...typography.section,
  },
  privacyToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  privacyTitle: {
    ...typography.bodyMedium,
  },
  privacySub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  addFriendRow: {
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
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  friendName: {
    ...typography.bodyMedium,
  },
  friendMeta: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  friendBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  acceptBtn: {
    width: 38,
    height: 38,
    borderRadius: radii.sm,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockBtn: {
    width: 38,
    height: 38,
    borderRadius: radii.sm,
    backgroundColor: colors.dangerMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusPill: {
    backgroundColor: colors.surface2,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusPillOk: {
    backgroundColor: colors.accentMuted,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  feedCard: {
    gap: spacing.xs,
  },
  feedTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  feedAuthor: {
    ...typography.bodyMedium,
  },
  feedUser: {
    color: colors.textMuted,
    fontWeight: '400',
  },
  feedTitle: {
    ...typography.section,
    marginTop: 2,
  },
  feedSummary: {
    ...typography.caption,
  },
  feedPhotoStub: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.bg,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginVertical: spacing.xs,
  },
  feedPhotoStubText: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  feedMetaVal: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.accent,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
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
  field: {
    gap: spacing.xs,
  },
  twoCol: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  importPreview: {
    width: '100%',
    height: 220,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.imageOutline,
  },
  exifBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.inner,
    borderWidth: 1,
  },
  exifFound: {
    backgroundColor: colors.accentMuted,
    borderColor: colors.accentBorder,
  },
  exifMissing: {
    backgroundColor: colors.warningMuted,
    borderColor: 'rgba(245, 158, 11, 0.45)',
  },
  exifText: {
    fontSize: 12,
    color: colors.textPrimary,
    flex: 1,
    lineHeight: 17,
  },
  datePickRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
  },
  recapLinkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  recapLinkIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.inner,
    backgroundColor: colors.accentMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
