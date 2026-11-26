import React, {useRef, useState} from 'react';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import {
  TurboVideo,
  clearVideoCache,
  downloadVideoOffline,
  getVideoCacheStats,
  listOfflineDownloads,
  preloadVideo,
  type NetworkMode,
  type TurboVideoRef,
} from '../src';

const HLS =
  'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8';
const MP4 =
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4';

export default function App() {
  const ref = useRef<TurboVideoRef>(null);
  const [usePlaylist, setUsePlaylist] = useState(true);
  const [dataSaver, setDataSaver] = useState(false);
  const [pip, setPip] = useState(true);
  const [background, setBackground] = useState(true);
  const [status, setStatus] = useState('Ready');
  const networkMode: NetworkMode = dataSaver ? 'dataSaver' : 'auto';

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.heading}>Turbo Video 2.0</Text>
        <TurboVideo
          ref={ref}
          style={styles.player}
          playlist={
            usePlaylist
              ? [
                  {uri: HLS, type: 'hls', title: 'HLS sample'},
                  {uri: MP4, type: 'mp4', title: 'Big Buck Bunny'},
                ]
              : undefined
          }
          source={usePlaylist ? undefined : {uri: MP4, type: 'mp4', title: 'Bunny'}}
          networkMode={networkMode}
          autoEnterPipOnBackground={pip}
          playInBackground={background}
          cache={{enabled: true, maxSizeMb: 512}}
          scrubPreview
          brightnessGesture
          horizontalSeekGesture
          showNextPrevious={usePlaylist}
          chapters={[
            {timeMs: 0, title: 'Start'},
            {timeMs: 30_000, title: 'Chapter'},
          ]}
          onError={event => setStatus(event.message)}
        />

        <Row label="Playlist mode" value={usePlaylist} onChange={setUsePlaylist} />
        <Row label="Data saver" value={dataSaver} onChange={setDataSaver} />
        <Row label="PiP on background" value={pip} onChange={setPip} />
        <Row label="Play in background" value={background} onChange={setBackground} />

        <View style={styles.actions}>
          <Button
            label="Capture"
            onPress={async () => {
              const frame = await ref.current?.captureFrame();
              setStatus(frame ? 'Frame captured' : 'Capture failed');
            }}
          />
          <Button
            label="Preload"
            onPress={() => {
              preloadVideo(MP4).then(ok => setStatus(ok ? 'Preloaded' : 'Preload failed'));
            }}
          />
          <Button
            label="Offline"
            onPress={async () => {
              const job = await downloadVideoOffline(MP4, {title: 'Bunny'});
              const list = await listOfflineDownloads();
              setStatus(job ? `Offline ${job.state} · ${list.length} items` : 'Offline failed');
            }}
          />
          <Button
            label="Cache"
            onPress={async () => {
              const stats = await getVideoCacheStats();
              setStatus(
                stats
                  ? `${(stats.bytesUsed / (1024 * 1024)).toFixed(1)} MB cached`
                  : 'No cache',
              );
            }}
          />
          <Button label="Clear" onPress={() => clearVideoCache().then(() => setStatus('Cleared'))} />
        </View>
        <Text style={styles.status}>{status}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Switch value={value} onValueChange={onChange} />
    </View>
  );
}

function Button({label, onPress}: {label: string; onPress: () => void}) {
  return (
    <Pressable style={styles.button} onPress={onPress}>
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#0E141B'},
  content: {padding: 16},
  heading: {color: '#fff', fontSize: 22, fontWeight: '700', marginBottom: 12},
  player: {borderRadius: 12},
  row: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {color: '#fff', fontSize: 16},
  actions: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 18},
  button: {
    backgroundColor: '#163140',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  buttonText: {color: '#3DDCFF', fontWeight: '700'},
  status: {color: '#9BB0C0', marginTop: 14},
});
