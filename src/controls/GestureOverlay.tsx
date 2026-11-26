import React, {useRef} from 'react';
import {PanResponder, StyleSheet, Text, View} from 'react-native';

type Props = {
  enabledVolume: boolean;
  enabledBrightness: boolean;
  enabledSeek: boolean;
  durationMs: number;
  positionMs: number;
  volume: number;
  onVolume: (volume: number) => void;
  onBrightness: (brightness: number) => void;
  onSeekPreview: (positionMs: number) => void;
  onSeekCommit: (positionMs: number) => void;
  brightness: number;
};

export function GestureOverlay({
  enabledVolume,
  enabledBrightness,
  enabledSeek,
  durationMs,
  positionMs,
  volume,
  onVolume,
  onBrightness,
  onSeekPreview,
  onSeekCommit,
  brightness,
}: Props) {
  const mode = useRef<'none' | 'volume' | 'brightness' | 'seek'>('none');
  const start = useRef({volume, brightness, position: positionMs, x: 0, y: 0});
  const [hud, setHud] = React.useState<string | null>(null);

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_event, gesture) => {
        return (
          Math.abs(gesture.dx) > 8 ||
          Math.abs(gesture.dy) > 8
        );
      },
      onPanResponderGrant: event => {
        start.current = {
          volume,
          brightness,
          position: positionMs,
          x: event.nativeEvent.locationX,
          y: event.nativeEvent.locationY,
        };
        mode.current = 'none';
      },
      onPanResponderMove: (event, gesture) => {
        const width = Math.max(1, (event.nativeEvent as any).target?.width ?? 300);
        if (mode.current === 'none') {
          if (Math.abs(gesture.dx) > Math.abs(gesture.dy) && enabledSeek && durationMs > 0) {
            mode.current = 'seek';
          } else if (gesture.dy !== 0) {
            const leftSide = start.current.x < width * 0.45;
            if (leftSide && enabledBrightness) {
              mode.current = 'brightness';
            } else if (!leftSide && enabledVolume) {
              mode.current = 'volume';
            }
          }
        }
        if (mode.current === 'volume') {
          const next = Math.min(1, Math.max(0, start.current.volume - gesture.dy / 220));
          onVolume(next);
          setHud(`Vol ${Math.round(next * 100)}%`);
        } else if (mode.current === 'brightness') {
          const next = Math.min(1, Math.max(0, start.current.brightness - gesture.dy / 220));
          onBrightness(next);
          setHud(`Bright ${Math.round(next * 100)}%`);
        } else if (mode.current === 'seek') {
          const delta = (gesture.dx / 240) * Math.min(durationMs, 60_000);
          const next = Math.min(durationMs, Math.max(0, start.current.position + delta));
          onSeekPreview(next);
          setHud(`${gesture.dx >= 0 ? '+' : ''}${Math.round(delta / 1000)}s`);
        }
      },
      onPanResponderRelease: (_event, gesture) => {
        if (mode.current === 'seek') {
          const delta = (gesture.dx / 240) * Math.min(durationMs, 60_000);
          const next = Math.min(durationMs, Math.max(0, start.current.position + delta));
          onSeekCommit(next);
        }
        mode.current = 'none';
        setHud(null);
      },
      onPanResponderTerminate: () => {
        mode.current = 'none';
        setHud(null);
      },
    }),
  ).current;

  return (
    <View style={StyleSheet.absoluteFill} {...pan.panHandlers}>
      {hud ? (
        <View pointerEvents="none" style={styles.hud}>
          <Text style={styles.hudText}>{hud}</Text>
        </View>
      ) : null}
      <View
        pointerEvents="none"
        style={[styles.dim, {opacity: Math.max(0, 0.55 - brightness * 0.55)}]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hud: {
    position: 'absolute',
    alignSelf: 'center',
    top: '42%',
    backgroundColor: 'rgba(0,0,0,0.7)',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  hudText: {
    color: '#fff',
    fontWeight: '700',
  },
  dim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000',
  },
});
