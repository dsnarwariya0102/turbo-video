#import <React/RCTView.h>
#import <AVFoundation/AVFoundation.h>
#import <AVKit/AVKit.h>

NS_ASSUME_NONNULL_BEGIN

@interface TurboVideoView : RCTView

@property (nonatomic, copy, nullable) NSString *sourceUri;
@property (nonatomic, copy, nullable) NSString *sourceHeaders;
@property (nonatomic, copy) NSString *sourceType;
@property (nonatomic, assign) BOOL paused;
@property (nonatomic, assign) BOOL repeat;
@property (nonatomic, assign) BOOL muted;
@property (nonatomic, assign) float volume;
@property (nonatomic, assign) float rate;
@property (nonatomic, copy) NSString *resizeMode;
@property (nonatomic, assign) double maxBitrate;
@property (nonatomic, assign) BOOL dataSaver;
@property (nonatomic, assign) BOOL cacheEnabled;
@property (nonatomic, assign) NSInteger progressIntervalMs;
@property (nonatomic, assign) double startPositionMs;
@property (nonatomic, assign) BOOL autoPip;
@property (nonatomic, assign) BOOL playInBackground;
@property (nonatomic, copy, nullable) NSString *title;
@property (nonatomic, assign) NSInteger selectedTrack;
@property (nonatomic, assign) NSInteger selectedTextTrack;
@property (nonatomic, assign) NSInteger selectedAudioTrack;
@property (nonatomic, assign) NSInteger minBufferMs;
@property (nonatomic, assign) NSInteger maxBufferMs;
@property (nonatomic, assign) NSInteger bufferForPlaybackMs;
@property (nonatomic, assign) BOOL adaptiveOnStall;
@property (nonatomic, assign) NSInteger seekToleranceMs;
@property (nonatomic, assign) double clipStartMs;
@property (nonatomic, assign) double clipEndMs;
@property (nonatomic, copy, nullable) NSString *sideloadedTextTracksJson;
@property (nonatomic, assign) BOOL allowsExternalPlayback;
@property (nonatomic, copy) NSString *ignoreSilentSwitch;
@property (nonatomic, copy) NSString *mixWithOthers;
@property (nonatomic, assign) BOOL preventsDisplaySleep;
@property (nonatomic, assign) BOOL mirror;

@property (nonatomic, copy, nullable) RCTDirectEventBlock onVideoLoad;
@property (nonatomic, copy, nullable) RCTDirectEventBlock onVideoProgress;
@property (nonatomic, copy, nullable) RCTDirectEventBlock onVideoBuffer;
@property (nonatomic, copy, nullable) RCTDirectEventBlock onVideoSeek;
@property (nonatomic, copy, nullable) RCTDirectEventBlock onVideoEnd;
@property (nonatomic, copy, nullable) RCTDirectEventBlock onVideoError;
@property (nonatomic, copy, nullable) RCTDirectEventBlock onVideoPipChange;
@property (nonatomic, copy, nullable) RCTDirectEventBlock onVideoReady;
@property (nonatomic, copy, nullable) RCTDirectEventBlock onVideoBandwidth;
@property (nonatomic, copy, nullable) RCTDirectEventBlock onVideoPlaybackState;
@property (nonatomic, copy, nullable) RCTDirectEventBlock onVideoCache;
@property (nonatomic, copy, nullable) RCTDirectEventBlock onVideoExternalPlayback;
@property (nonatomic, copy, nullable) RCTDirectEventBlock onVideoMetrics;

- (void)seekToMs:(double)positionMs;
- (void)enterPip;
- (void)exitPip;
- (void)reload;
- (void)applyPaused:(BOOL)paused;
- (void)selectAudioTrack:(NSInteger)index;
- (double)currentPositionMs;
- (nullable NSString *)captureFrameDataUri;
- (nullable NSString *)thumbnailAtMs:(double)positionMs;
- (NSDictionary *)metrics;

@end

NS_ASSUME_NONNULL_END
