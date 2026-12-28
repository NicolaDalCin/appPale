import React, { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { EXERCISE_IMAGE_BASE_URL, type Exercise } from '../../types/models';
import { getPrimaryMuscleGroup, type MuscleGroupId } from '../../utils/muscles';

interface ExerciseThumbnailProps {
  exercise?: Pick<Exercise, 'images' | 'primaryMuscles'> | null;
  size?: number;
  shape?: 'circle' | 'rounded';
  borderRadius?: number;
  fallbackGroup?: MuscleGroupId;
}

export function ExerciseThumbnail({
  exercise,
  size = 46,
  shape = 'circle',
  borderRadius,
  fallbackGroup = 'chest',
}: ExerciseThumbnailProps) {
  const [failed, setFailed] = useState(false);
  const groupId = exercise ? getPrimaryMuscleGroup(exercise) : fallbackGroup;
  const resolvedRadius = shape === 'circle' ? size / 2 : borderRadius ?? 12;
  const imageUri =
    !failed && exercise?.images && exercise.images.length > 0
      ? `${EXERCISE_IMAGE_BASE_URL}${exercise.images[0]}`
      : null;

  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: resolvedRadius,
        },
      ]}
    >
      {/* Sfondo chiaro + omino anatomico vettoriale come fallback offline */}
      <View style={styles.fallbackCenter}>
        <MuscleIconSvg group={groupId} size={Math.round(size * 0.72)} color="#1E2430" />
      </View>

      {imageUri ? (
        <Image
          source={{ uri: imageUri }}
          style={[StyleSheet.absoluteFill, { borderRadius: resolvedRadius }]}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
      ) : null}
    </View>
  );
}

/**
 * Omino anatomico circolare con il muscolo selezionato evidenziato in blu (#2563EB).
 */
export function AnatomicalMuscleAvatar({
  muscleId,
  view = 'front',
  size = 40,
  highlightColor = '#2563EB',
}: {
  muscleId: string;
  view?: 'front' | 'back';
  size?: number;
  highlightColor?: string;
}) {
  const baseBody = '#CBD5E1';
  const outline = '#64748B';
  const active = (ids: string[]) => (ids.includes(muscleId) ? highlightColor : baseBody);
  const activeOpacity = (ids: string[]) => (ids.includes(muscleId) ? 1 : 0.7);

  return (
    <View
      style={[
        styles.circleAvatar,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
    >
      <Svg width={size * 0.84} height={size * 0.84} viewBox="0 0 40 40" fill="none">
        {/* Testa */}
        <Circle
          cx={20}
          cy={5.6}
          r={3.2}
          fill={baseBody}
          stroke={outline}
          strokeWidth={0.8}
        />
        {/* Collo */}
        <Rect
          x={18.2}
          y={8.4}
          width={3.6}
          height={2.6}
          rx={1}
          fill={active(['neck'])}
          opacity={activeOpacity(['neck'])}
        />
        {/* Trapezi */}
        <Path
          d="M14.5 11.2 18.2 9.4h3.6l3.7 1.8-1.5 1.8h-8l-1.5-1.8Z"
          fill={active(['traps'])}
          opacity={activeOpacity(['traps'])}
        />

        {view === 'front' ? (
          <>
            {/* Petto */}
            <Path
              d="M13.6 12.6h12.8l-.8 5.2H14.4l-.8-5.2Z"
              fill={active(['chest'])}
              opacity={activeOpacity(['chest'])}
              stroke={outline}
              strokeWidth={0.6}
            />
            {/* Addominali */}
            <Path
              d="M15 18.2h10l-.6 6.8h-8.8l-.6-6.8Z"
              fill={active(['abdominals'])}
              opacity={activeOpacity(['abdominals'])}
              stroke={outline}
              strokeWidth={0.6}
            />
            {/* Spalle */}
            <Circle cx={11.8} cy={13.5} r={2.4} fill={active(['shoulders'])} opacity={activeOpacity(['shoulders'])} />
            <Circle cx={28.2} cy={13.5} r={2.4} fill={active(['shoulders'])} opacity={activeOpacity(['shoulders'])} />
            {/* Bicipiti */}
            <Rect x={9.1} y={15.2} width={3.2} height={5.2} rx={1.5} fill={active(['biceps'])} opacity={activeOpacity(['biceps'])} />
            <Rect x={27.7} y={15.2} width={3.2} height={5.2} rx={1.5} fill={active(['biceps'])} opacity={activeOpacity(['biceps'])} />
            {/* Avambracci */}
            <Rect x={8.5} y={20.4} width={2.8} height={5.2} rx={1.3} fill={active(['forearms'])} opacity={activeOpacity(['forearms'])} />
            <Rect x={28.7} y={20.4} width={2.8} height={5.2} rx={1.3} fill={active(['forearms'])} opacity={activeOpacity(['forearms'])} />
            {/* Adduttori (interno coscia) */}
            <Path d="M18.4 25.4h3.2l-.6 6.2h-2l-.6-6.2Z" fill={active(['adductors'])} opacity={activeOpacity(['adductors'])} />
            {/* Quadricipiti */}
            <Path d="M14.8 25.2h3.6l-.8 7.5h-2.8l0-7.5Z" fill={active(['quadriceps'])} opacity={activeOpacity(['quadriceps'])} stroke={outline} strokeWidth={0.5} />
            <Path d="M21.6 25.2h3.6v7.5h-2.8l-.8-7.5Z" fill={active(['quadriceps'])} opacity={activeOpacity(['quadriceps'])} stroke={outline} strokeWidth={0.5} />
            {/* Tibie */}
            <Rect x={14.8} y={33} width={2.8} height={5.5} rx={1.2} fill={baseBody} />
            <Rect x={22.4} y={33} width={2.8} height={5.5} rx={1.2} fill={baseBody} />
          </>
        ) : (
          <>
            {/* Parte superiore schiena */}
            <Path
              d="M13.6 12.6h12.8l-1.2 4.6H14.8l-1.2-4.6Z"
              fill={active(['middle back'])}
              opacity={activeOpacity(['middle back'])}
              stroke={outline}
              strokeWidth={0.6}
            />
            {/* Dorsali */}
            <Path
              d="M14.2 15.6h11.6l-1.8 6.4h-8l-1.8-6.4Z"
              fill={active(['lats'])}
              opacity={activeOpacity(['lats'])}
              stroke={outline}
              strokeWidth={0.5}
            />
            {/* Lombari */}
            <Path
              d="M16.2 21.8h7.6l-.5 3h-6.6l-.5-3Z"
              fill={active(['lower back'])}
              opacity={activeOpacity(['lower back'])}
            />
            {/* Spalle */}
            <Circle cx={11.8} cy={13.5} r={2.4} fill={active(['shoulders'])} opacity={activeOpacity(['shoulders'])} />
            <Circle cx={28.2} cy={13.5} r={2.4} fill={active(['shoulders'])} opacity={activeOpacity(['shoulders'])} />
            {/* Tricipiti */}
            <Rect x={9.1} y={15.2} width={3.2} height={5.2} rx={1.5} fill={active(['triceps'])} opacity={activeOpacity(['triceps'])} />
            <Rect x={27.7} y={15.2} width={3.2} height={5.2} rx={1.5} fill={active(['triceps'])} opacity={activeOpacity(['triceps'])} />
            {/* Avambracci */}
            <Rect x={8.5} y={20.4} width={2.8} height={5.2} rx={1.3} fill={baseBody} />
            <Rect x={28.7} y={20.4} width={2.8} height={5.2} rx={1.3} fill={baseBody} />
            {/* Glutei */}
            <Path
              d="M14.8 24.4h10.4l.4 3.8H14.4l.4-3.8Z"
              fill={active(['glutes'])}
              opacity={activeOpacity(['glutes'])}
              stroke={outline}
              strokeWidth={0.5}
            />
            {/* Abduttori (esterno anca) */}
            <Rect x={13.4} y={25.2} width={1.8} height={3.6} rx={0.8} fill={active(['abductors'])} opacity={activeOpacity(['abductors'])} />
            <Rect x={24.8} y={25.2} width={1.8} height={3.6} rx={0.8} fill={active(['abductors'])} opacity={activeOpacity(['abductors'])} />
            {/* Femorali */}
            <Path d="M14.8 28.4h4l-.8 4.6h-3l-.2-4.6Z" fill={active(['hamstrings'])} opacity={activeOpacity(['hamstrings'])} stroke={outline} strokeWidth={0.5} />
            <Path d="M21.2 28.4h4l-.2 4.6h-3l-.8-4.6Z" fill={active(['hamstrings'])} opacity={activeOpacity(['hamstrings'])} stroke={outline} strokeWidth={0.5} />
            {/* Polpacci */}
            <Path d="M14.9 33.1h3l-.6 5.2h-1.8l-.6-5.2Z" fill={active(['calves'])} opacity={activeOpacity(['calves'])} />
            <Path d="M22.1 33.1h3l-.6 5.2h-1.8l-.6-5.2Z" fill={active(['calves'])} opacity={activeOpacity(['calves'])} />
          </>
        )}
      </Svg>
    </View>
  );
}

/**
 * Icona attrezzo pulita dentro un cerchio bianco per la bottom sheet Attrezzatura.
 */
export function EquipmentIconSvg({
  equipmentId,
  size = 40,
}: {
  equipmentId: string;
  size?: number;
}) {
  const stroke = '#1E293B';
  const fill = '#334155';
  const iconSize = Math.round(size * 0.62);

  return (
    <View
      style={[
        styles.circleAvatar,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
    >
      <Svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none">
        {equipmentId === 'body only' ? (
          <>
            <Circle cx={12} cy={6} r={2.5} stroke={stroke} strokeWidth={1.8} />
            <Path d="M12 8.8v6.2M7.5 11.5h9M12 15l-3.2 5M12 15l3.2 5" stroke={stroke} strokeWidth={1.8} strokeLinecap="round" />
          </>
        ) : equipmentId === 'barbell' ? (
          <>
            <Line x1={3} y1={12} x2={21} y2={12} stroke={stroke} strokeWidth={2.2} strokeLinecap="round" />
            <Rect x={4.5} y={7.5} width={2.6} height={9} rx={1} fill={fill} />
            <Rect x={16.9} y={7.5} width={2.6} height={9} rx={1} fill={fill} />
            <Rect x={7.8} y={9.2} width={1.6} height={5.6} rx={0.6} fill={stroke} />
            <Rect x={14.6} y={9.2} width={1.6} height={5.6} rx={0.6} fill={stroke} />
          </>
        ) : equipmentId === 'plate' ? (
          <>
            <Circle cx={12} cy={12} r={8.2} fill={fill} fillOpacity={0.18} stroke={stroke} strokeWidth={2} />
            <Circle cx={12} cy={12} r={2.4} fill="#FFFFFF" stroke={stroke} strokeWidth={1.8} />
          </>
        ) : equipmentId === 'suspension' ? (
          <>
            <Path d="M7 3v9M17 3v9M7 12l-2 4.5h4L7 12ZM17 12l-2 4.5h4L17 12Z" stroke={stroke} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
            <Line x1={5.5} y1={18.5} x2={8.5} y2={18.5} stroke={stroke} strokeWidth={2.2} strokeLinecap="round" />
            <Line x1={15.5} y1={18.5} x2={18.5} y2={18.5} stroke={stroke} strokeWidth={2.2} strokeLinecap="round" />
          </>
        ) : equipmentId === 'bands' ? (
          <>
            <Path d="M6 17c0-5 2.5-10 6-10s6 5 6 10c0 2.2-2.7 3.5-6 3.5S6 19.2 6 17Z" stroke={stroke} strokeWidth={2} fill={fill} fillOpacity={0.12} />
            <Path d="M9.5 16c0-3 1.1-5.5 2.5-5.5s2.5 2.5 2.5 5.5" stroke={stroke} strokeWidth={1.5} strokeLinecap="round" />
          </>
        ) : equipmentId === 'kettlebells' ? (
          <>
            <Path d="M8.5 9.2a3.5 3.5 0 0 1 7 0" stroke={stroke} strokeWidth={2} strokeLinecap="round" />
            <Circle cx={12} cy={14.5} r={5.4} fill={fill} fillOpacity={0.22} stroke={stroke} strokeWidth={1.9} />
            <Path d="M9 19.3h6" stroke={stroke} strokeWidth={1.8} strokeLinecap="round" />
          </>
        ) : equipmentId === 'machine' ? (
          <>
            <Rect x={4.5} y={4.5} width={15} height={15} rx={2.5} stroke={stroke} strokeWidth={1.8} fill={fill} fillOpacity={0.08} />
            <Path d="M8 9h8M8 12.5h8M8 16h5" stroke={stroke} strokeWidth={1.8} strokeLinecap="round" />
          </>
        ) : equipmentId === 'dumbbell' ? (
          <>
            <Line x1={6.5} y1={12} x2={17.5} y2={12} stroke={stroke} strokeWidth={2.4} strokeLinecap="round" />
            <Rect x={4} y={8} width={3.2} height={8} rx={1.2} fill={fill} />
            <Rect x={16.8} y={8} width={3.2} height={8} rx={1.2} fill={fill} />
          </>
        ) : equipmentId === 'cable' ? (
          <>
            <Circle cx={12} cy={6.5} r={2.8} stroke={stroke} strokeWidth={1.8} />
            <Line x1={12} y1={9.3} x2={12} y2={17} stroke={stroke} strokeWidth={1.8} />
            <Path d="M8.5 20.5 12 17l3.5 3.5" stroke={stroke} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          </>
        ) : (
          <>
            <Circle cx={7} cy={12} r={1.8} fill={fill} />
            <Circle cx={12} cy={12} r={1.8} fill={fill} />
            <Circle cx={17} cy={12} r={1.8} fill={fill} />
          </>
        )}
      </Svg>
    </View>
  );
}

export function MuscleIconSvg({
  group,
  size = 28,
}: {
  group: MuscleGroupId;
  size?: number;
  color?: string;
}) {
  const map: Record<MuscleGroupId, { muscleId: string; view: 'front' | 'back' }> = {
    chest: { muscleId: 'chest', view: 'front' },
    back: { muscleId: 'lats', view: 'back' },
    shoulders: { muscleId: 'shoulders', view: 'front' },
    biceps: { muscleId: 'biceps', view: 'front' },
    triceps: { muscleId: 'triceps', view: 'back' },
    quads: { muscleId: 'quadriceps', view: 'front' },
    posterior: { muscleId: 'hamstrings', view: 'back' },
    core: { muscleId: 'abdominals', view: 'front' },
    calves: { muscleId: 'calves', view: 'back' },
  };
  const cfg = map[group] ?? map.chest;
  return (
    <AnatomicalMuscleAvatar
      muscleId={cfg.muscleId}
      view={cfg.view}
      size={size}
      highlightColor="#2563EB"
    />
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    backgroundColor: '#F4F6FA',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    position: 'relative',
  },
  fallbackCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleAvatar: {
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
