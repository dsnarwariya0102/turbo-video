#import "TurboVideoViewManager.h"
#import "TurboVideoView.h"

@implementation TurboVideoViewManager

RCT_EXPORT_MODULE(TurboVideoView)

+ (BOOL)requiresMainQueueSetup {
  return YES;
}

- (UIView *)view {
  return [TurboVideoView new];
}

RCT_EXPORT_VIEW_PROPERTY(sourceUri, NSString)
RCT_EXPORT_VIEW_PROPERTY(sourceHeaders, NSString)
RCT_EXPORT_VIEW_PROPERTY(sourceType, NSString)
RCT_EXPORT_VIEW_PROPERTY(paused, BOOL)
RCT_EXPORT_VIEW_PROPERTY(repeat, BOOL)
RCT_EXPORT_VIEW_PROPERTY(muted, BOOL)
RCT_EXPORT_VIEW_PROPERTY(volume, float)
RCT_EXPORT_VIEW_PROPERTY(rate, float)
RCT_EXPORT_VIEW_PROPERTY(resizeMode, NSString)
RCT_EXPORT_VIEW_PROPERTY(maxBitrate, double)
RCT_EXPORT_VIEW_PROPERTY(dataSaver, BOOL)
RCT_EXPORT_VIEW_PROPERTY(cacheEnabled, BOOL)
RCT_EXPORT_VIEW_PROPERTY(progressIntervalMs, NSInteger)
RCT_EXPORT_VIEW_PROPERTY(startPositionMs, double)
RCT_EXPORT_VIEW_PROPERTY(autoPip, BOOL)
RCT_EXPORT_VIEW_PROPERTY(playInBackground, BOOL)
RCT_EXPORT_VIEW_PROPERTY(title, NSString)
RCT_EXPORT_VIEW_PROPERTY(selectedTrack, NSInteger)
RCT_EXPORT_VIEW_PROPERTY(selectedTextTrack, NSInteger)
RCT_EXPORT_VIEW_PROPERTY(minBufferMs, NSInteger)
RCT_EXPORT_VIEW_PROPERTY(maxBufferMs, NSInteger)
RCT_EXPORT_VIEW_PROPERTY(bufferForPlaybackMs, NSInteger)
RCT_EXPORT_VIEW_PROPERTY(adaptiveOnStall, BOOL)
RCT_EXPORT_VIEW_PROPERTY(seekToleranceMs, NSInteger)
RCT_EXPORT_VIEW_PROPERTY(selectedAudioTrack, NSInteger)
RCT_EXPORT_VIEW_PROPERTY(clipStartMs, double)
RCT_EXPORT_VIEW_PROPERTY(clipEndMs, double)
RCT_EXPORT_VIEW_PROPERTY(sideloadedTextTracksJson, NSString)
RCT_EXPORT_VIEW_PROPERTY(allowsExternalPlayback, BOOL)
RCT_EXPORT_VIEW_PROPERTY(ignoreSilentSwitch, NSString)
RCT_EXPORT_VIEW_PROPERTY(mixWithOthers, NSString)
RCT_EXPORT_VIEW_PROPERTY(preventsDisplaySleep, BOOL)
RCT_EXPORT_VIEW_PROPERTY(mirror, BOOL)

RCT_EXPORT_VIEW_PROPERTY(onVideoLoad, RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onVideoProgress, RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onVideoBuffer, RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onVideoSeek, RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onVideoEnd, RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onVideoError, RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onVideoPipChange, RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onVideoReady, RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onVideoBandwidth, RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onVideoPlaybackState, RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onVideoCache, RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onVideoExternalPlayback, RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onVideoMetrics, RCTDirectEventBlock)

@end
