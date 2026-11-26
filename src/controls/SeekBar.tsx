import React, {useMemo, useRef, useState} from 'react';
import {
  PanResponder,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import type {BufferedRange, Chapter} from '../types';
import {clamp, formatTime, ratioToMs} from '../time';

type SeekBarProps = {
  durationMs: number;
  positionMs: number;
  bufferedPositionMs: number;
  bufferedRanges: BufferedRange[];
  chapters?: Chapter[];
  playedColor: string;
  bufferedColor: string;
  trackColor: string;
  thumbColor: string;
  height: number;
  textColor: string;
  disabled?: boolean;
  onScrubStart?: (positionMs: number) => void;
  onScrub?: (positionMs: number) => void;
  onScrubEnd?: (positionMs: number) => void;
};

export function SeekBar({
  durationMs,
  positionMs,
  bufferedPositionMs,
  bufferedRanges,
  chapters = [],
  playedColor,
  bufferedColor,
  trackColor,
  thumbColor,
  height,
  textColor,
  disabled,
  onScrubStart,
  onScrub,
  onScrubEnd,
}: SeekBarProps) {
  const widthRef = useRef(1);
  const grantRef = useRef({pageX: 0, locationX: 0});
  const dragMs = useRef<number | null>(null);
  const [scrubMs, setScrubMs] = useState<number | null>(null);
  const [barWidth, setBarWidth] = useState(0);

  const displayedMs = scrubMs ?? positionMs;
  const progress = durationMs > 0 ? clamp(displayedMs / durationMs, 0, 1) : 0;
  const buffered =
    durationMs > 0 ? clamp(bufferedPositionMs / durationMs, 0, 1) : 0;

  const msFromLocalX = (localX: number) => {
    const width = widthRef.current || 1;
    return ratioToMs(localX / width, durationMs);
  };

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !disabled && durationMs > 0,
        onMoveShouldSetPanResponder: () => !disabled && durationMs > 0,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: event => {
          grantRef.current = {
            pageX: event.nativeEvent.pageX,
            locationX: event.nativeEvent.locationX,
          };
          const ms = msFromLocalX(event.nativeEvent.locationX);
          dragMs.current = ms;
          setScrubMs(ms);
          onScrubStart?.(ms);
        },
        onPanResponderMove: event => {
          const dx = event.nativeEvent.pageX - grantRef.current.pageX;
          const ms = msFromLocalX(grantRef.current.locationX + dx);
          dragMs.current = ms;
          setScrubMs(ms);
          onScrub?.(ms);
        },
        onPanResponderRelease: () => {
          const ms = dragMs.current ?? displayedMs;
          dragMs.current = null;
          setScrubMs(null);
          onScrubEnd?.(ms);
        },
        onPanResponderTerminate: () => {
          dragMs.current = null;
          setScrubMs(null);
        },
      }),
    // Rebind when duration changes so the closure sees the latest length.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [disabled, durationMs, onScrub, onScrubEnd, onScrubStart],
  );

  const onLayout = (event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;
    widthRef.current = width;
    setBarWidth(width);
  };

  const ranges =
    bufferedRanges.length > 0
      ? bufferedRanges
      : buffered > 0
        ? [{startMs: 0, endMs: bufferedPositionMs}]
        : [];

  return (
    <View
      style={styles.hit}
      onLayout={onLayout}
      accessibilityRole="adjustable"
      accessibilityValue={{
        min: 0,
        max: Math.round(durationMs),
        now: Math.round(displayedMs),
        text: formatTime(displayedMs),
      }}
      {...pan.panHandlers}>
      <View style={[styles.track, {height, backgroundColor: trackColor}]}>
        {ranges.map((range, index) => {
          if (durationMs <= 0 || barWidth <= 0) {
            return null;
          }
          const start = clamp(range.startMs / durationMs, 0, 1);
          const end = clamp(range.endMs / durationMs, 0, 1);
          return (
            <View
              key={`${range.startMs}-${range.endMs}-${index}`}
              style={[
                styles.range,
                {
                  left: start * barWidth,
                  width: Math.max(0, (end - start) * barWidth),
                  backgroundColor: bufferedColor,
                },
              ]}
            />
          );
        })}
        <View
          style={[
            styles.played,
            {width: `${progress * 100}%`, backgroundColor: playedColor},
          ]}
        />
        {chapters.map(chapter => {
          if (durationMs <= 0) {
            return null;
          }
          const left = clamp(chapter.timeMs / durationMs, 0, 1) * 100;
          return (
            <View
              key={`${chapter.timeMs}-${chapter.title}`}
              style={[styles.chapter, {left: `${left}%`, backgroundColor: thumbColor}]}
            />
          );
        })}
      </View>
      <View
        pointerEvents="none"
        style={[
          styles.thumb,
          {
            left: `${progress * 100}%`,
            backgroundColor: thumbColor,
            borderColor: playedColor,
          },
        ]}
      />
      {scrubMs != null ? (
        <View
          pointerEvents="none"
          style={[styles.bubble, {left: `${progress * 100}%`}]}>
          <Text style={[styles.bubbleText, {color: textColor}]}>
            {formatTime(scrubMs)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hit: {
    height: 28,
    justifyContent: 'center',
  },
  track: {
    borderRadius: 99,
    overflow: 'hidden',
    width: '100%',
  },
  range: {
    position: 'absolute',
    top: 0,
    bottom: 0,
  },
  played: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
  },
  chapter: {
    position: 'absolute',
    top: -2,
    width: 2,
    height: 8,
    marginLeft: -1,
    opacity: 0.9,
  },
  thumb: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    marginLeft: -7,
    borderWidth: 2,
    top: 7,
  },
  bubble: {
    position: 'absolute',
    top: -28,
    marginLeft: -28,
    minWidth: 56,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.8)',
    alignItems: 'center',
  },
  bubbleText: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
});
