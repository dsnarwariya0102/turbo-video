# react-native-turbo-video 2.0

A React Native video player built to beat `react-native-video` on the features that matter for product apps: exact seeking, disk cache, offline downloads, picture-in-picture, low-bandwidth modes, playlist, scrub thumbnails, and full UI ownership.

Native engines: **Media3 ExoPlayer** (Android) and **AVPlayer** (iOS). Control surface: TurboModule `TurboVideoModule` (works on old + new architecture).

## Why this is stronger than `react-native-video`

| Capability | react-native-video | react-native-turbo-video 2.0 |
|---|---|---|
| Exact millisecond seek + finger-accurate scrub bar | Basic seek | Exact seek + buffered ranges + chapter marks + scrub thumbnails |
| Disk cache while playing | Limited / add-on | Built-in Media3 cache + iOS HLS/MP4 cache, limit/stats/clear |
| Offline download API | External libs | `downloadVideoOffline`, list/remove/local URI |
| Low / data-saver network modes | Manual bitrate hacks | Auto / Data saver / Low / Medium / High + stall step-down |
| Picture-in-picture + background | Partial | Auto PiP, Android media notification, iOS AirPlay |
| Playlist with next/previous | DIY | Built-in `playlist` + auto-advance |
| Sideloaded VTT/SRT | Yes | Yes |
| Audio track selection | Yes | Yes |
| Frame capture / thumbnail at time | DIY | `captureFrame`, `getThumbnailAt` |
| Playback metrics | Limited | stalls, bandwidth, dropped frames |
| Clip / trim range | DIY | `clipStartMs` / `clipEndMs` |
| YouTube-style gestures | DIY | volume / brightness / horizontal seek |
| Full custom controls | Limited | Replace whole UI or any section |
| TurboModule-ready | No | Yes |

`react-native-video` still has a longer public history and broader DRM/ads ecosystem. For a modern customizable player with cache + offline + exact UI control, this library is the stronger base.

## Install

```sh
yarn add file:../react-native-turbo-video
cd ios && pod install
```

### Android PiP

```xml
android:supportsPictureInPicture="true"
```

### iOS background / AirPlay / PiP

```xml
<key>UIBackgroundModes</key>
<array>
  <string>audio</string>
</array>
```

## Quick start

```tsx
import {TurboVideo, downloadVideoOffline} from 'react-native-turbo-video';

<TurboVideo
  source={{uri: 'https://example.com/master.m3u8', type: 'hls', title: 'Lesson'}}
  cache={{enabled: true, maxSizeMb: 512}}
  networkMode="auto"
  autoEnterPipOnBackground
  playInBackground
  scrubPreview
  brightnessGesture
  horizontalSeekGesture
  textTracks={[{uri: 'https://example.com/en.vtt', label: 'English', type: 'vtt'}]}
/>
```

## Playlist

```tsx
<TurboVideo
  playlist={[
    {uri: 'https://cdn/a.mp4', title: 'Intro'},
    {uri: 'https://cdn/b.m3u8', type: 'hls', title: 'Main'},
  ]}
  showNextPrevious
/>
```

## Offline

```tsx
import {
  downloadVideoOffline,
  listOfflineDownloads,
  getOfflineLocalUri,
  removeOfflineDownload,
} from 'react-native-turbo-video';

const job = await downloadVideoOffline(uri, {title: 'Lesson 1'});
const downloads = await listOfflineDownloads();
const local = await getOfflineLocalUri(job.id);
await removeOfflineDownload(job.id);
```

Progressive MP4 offline is the most reliable path. HLS offline stores the playlist/body for cache warming; full multi-variant HLS offline packaging can be extended later.

## Power APIs

```tsx
ref.current?.seekTo(12_500);
ref.current?.stepBy(5_000);
await ref.current?.captureFrame();
await ref.current?.getThumbnailAt(30_000);
await ref.current?.getMetrics();
```

## Own the UI

```tsx
<TurboVideo
  source={{uri}}
  renderControls={api => <MyUi {...api} />}
  renderSeekBar={api => <MySeek {...api} />}
/>
```

## Publish

```sh
npm publish
```

Sample screen: `example/App.tsx`.
