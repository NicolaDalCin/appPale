import React, { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { EXERCISE_IMAGE_BASE_URL, type Exercise } from '../../types/models';
import {
  getMuscleGroupMeta,
  getPrimaryMuscleGroup,
  type MuscleGroupId,
} from '../../utils/muscles';
import { colors } from '../../theme/tokens';

interface ExerciseThumbnailProps {
  exercise: Pick<Exercise, 'images' | 'primaryMuscles'>;
  size?: number;
  borderRadius?: number;
}

export function ExerciseThumbnail({
  exercise,
  size = 56,
  borderRadius = 12,
}: ExerciseThumbnailProps) {
  const [failed, setFailed] = useState(false);
  const groupId = getPrimaryMuscleGroup(exercise);
  const meta = getMuscleGroupMeta(groupId);
  const imageUri =
    !failed && exercise.images && exercise.images.length > 0
      ? `${EXERCISE_IMAGE_BASE_URL}${exercise.images[0]}`
      : null;

  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius,
          backgroundColor: colors.surface2,
        },
      ]}
    >
      {/* Icona distretto sempre presente come sfondo / fallback immediato offline */}
      <View style={styles.fallbackCenter}>
        <MuscleIconSvg group={groupId} size={Math.round(size * 0.56)} color={meta.color} />
      </View>

      {imageUri ? (
        <Image
          source={{ uri: imageUri }}
          style={[StyleSheet.absoluteFill, { borderRadius }]}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
      ) : null}

      {/* Micro-puntino identificativo del distretto principale */}
      <View
        style={[
          styles.dot,
          {
            backgroundColor: meta.color,
            borderColor: colors.bg,
          },
        ]}
      />
    </View>
  );
}

export function MuscleIconSvg({
  group,
  size = 28,
  color = colors.accent,
}: {
  group: MuscleGroupId;
  size?: number;
  color?: string;
}) {
  switch (group) {
    case 'chest':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M4 9c0-2 2-3.5 4.5-3.5S12 7 12 9v6.5c-2.5 1-5 .8-7-.8C4.3 14 4 12.8 4 11.5V9Z"
            fill={color}
            fillOpacity={0.22}
            stroke={color}
            strokeWidth={1.7}
            strokeLinejoin="round"
          />
          <Path
            d="M20 9c0-2-2-3.5-4.5-3.5S12 7 12 9v6.5c2.5 1 5 .8 7-.8.7-.7 1-1.9 1-3.2V9Z"
            fill={color}
            fillOpacity={0.22}
            stroke={color}
            strokeWidth={1.7}
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'back':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M5 5.5 12 9l7-3.5-2.5 10L12 19l-4.5-3.5L5 5.5Z"
            fill={color}
            fillOpacity={0.22}
            stroke={color}
            strokeWidth={1.7}
            strokeLinejoin="round"
          />
          <Path d="M12 9v10" stroke={color} strokeWidth={1.4} strokeLinecap="round" />
        </Svg>
      );
    case 'shoulders':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx={6.5} cy={11} r={3.8} fill={color} fillOpacity={0.22} stroke={color} strokeWidth={1.7} />
          <Circle cx={17.5} cy={11} r={3.8} fill={color} fillOpacity={0.22} stroke={color} strokeWidth={1.7} />
          <Path d="M10.2 10.5h3.6" stroke={color} strokeWidth={1.7} strokeLinecap="round" />
          <Path d="M8 16.5c2.5 1.5 5.5 1.5 8 0" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
        </Svg>
      );
    case 'biceps':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M6.5 16.5c-1-3.5 1-8.5 5.5-9.5 2-.4 3.5.8 3.2 2.6-.2 1.2-1 2.1-2.1 2.3 1.4.4 3.1 1.4 3.9 3.1.9 1.9.1 4-2.1 4.2-3.4.3-7.6-.2-8.4-2.7Z"
            fill={color}
            fillOpacity={0.22}
            stroke={color}
            strokeWidth={1.7}
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'triceps':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M7 5.5h6.5l3 6.5-2.8 6.5H8.5L6.5 12 7 5.5Z"
            fill={color}
            fillOpacity={0.22}
            stroke={color}
            strokeWidth={1.7}
            strokeLinejoin="round"
          />
          <Path d="M11 8v8" stroke={color} strokeWidth={1.4} strokeLinecap="round" />
        </Svg>
      );
    case 'quads':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M8.5 4.5 10.8 19H7.6L6 10.5c-.2-2 .8-4.5 2.5-6Z"
            fill={color}
            fillOpacity={0.22}
            stroke={color}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
          <Path
            d="M15.5 4.5 13.2 19h3.2l1.6-8.5c.2-2-.8-4.5-2.5-6Z"
            fill={color}
            fillOpacity={0.22}
            stroke={color}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'posterior':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M5 9.5C5 6.8 7 5 9.5 5c1.1 0 2 .4 2.5 1.1.5-.7 1.4-1.1 2.5-1.1C17 5 19 6.8 19 9.5c0 4.5-3.2 7.5-7 9.5-3.8-2-7-5-7-9.5Z"
            fill={color}
            fillOpacity={0.22}
            stroke={color}
            strokeWidth={1.7}
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'core_calves':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect x={6.5} y={4.5} width={4.6} height={4.4} rx={1.2} fill={color} fillOpacity={0.25} stroke={color} strokeWidth={1.5} />
          <Rect x={12.9} y={4.5} width={4.6} height={4.4} rx={1.2} fill={color} fillOpacity={0.25} stroke={color} strokeWidth={1.5} />
          <Rect x={6.5} y={10.2} width={4.6} height={4.4} rx={1.2} fill={color} fillOpacity={0.25} stroke={color} strokeWidth={1.5} />
          <Rect x={12.9} y={10.2} width={4.6} height={4.4} rx={1.2} fill={color} fillOpacity={0.25} stroke={color} strokeWidth={1.5} />
          <Rect x={6.5} y={15.9} width={4.6} height={3.8} rx={1.2} fill={color} fillOpacity={0.25} stroke={color} strokeWidth={1.5} />
          <Rect x={12.9} y={15.9} width={4.6} height={3.8} rx={1.2} fill={color} fillOpacity={0.25} stroke={color} strokeWidth={1.5} />
        </Svg>
      );
  }
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.imageOutline,
    position: 'relative',
  },
  fallbackCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 1.5,
  },
});
