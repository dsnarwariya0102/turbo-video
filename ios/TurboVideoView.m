#import "TurboVideoView.h"
#import "TurboVideoCache.h"
#import "TurboVideoRegistry.h"
#import <UIKit/UIKit.h>

@implementation TurboVideoView {
  AVPlayer *_player;
  AVPlayerLayer *_playerLayer;
  AVPlayerItem *_observedItem;
  id _timeObserver;
  AVPictureInPictureController *_pipController;
  BOOL _sourceDirty;
  BOOL _readyEmitted;
  BOOL _endedEmitted;
  BOOL _fromCache;
  BOOL _pausedByBackground;
  BOOL _observingDisplay;
  BOOL _ignoreCache;
  NSArray *_videoTracks;
  NSArray *_audioTracks;
  NSInteger _stallCap;
  NSInteger _stallCount;
  NSTimeInterval _stallStarted;
}

- (instancetype)initWithFrame:(CGRect)frame {
  if (self = [super initWithFrame:frame]) {
    self.backgroundColor = UIColor.blackColor;
    self.clipsToBounds = YES;
    _volume = 1;
    _rate = 1;
    _resizeMode = @"contain";
    _sourceType = @"auto";
    _cacheEnabled = YES;
    _progressIntervalMs = 250;
    _selectedTrack = -1;
    _selectedTextTrack = -1;
    _selectedAudioTrack = -1;
    _minBufferMs = 15000;
    _maxBufferMs = 50000;
    _bufferForPlaybackMs = 2500;
    _adaptiveOnStall = YES;
    _paused = YES;
    _clipStartMs = -1;
    _clipEndMs = -1;
    _allowsExternalPlayback = YES;
    _ignoreSilentSwitch = @"ignore";
    _mixWithOthers = @"inherit";
    _preventsDisplaySleep = YES;
    _mirror = NO;
    _sideloadedTextTracksJson = @"[]";
    _audioTracks = @[];
    _playerLayer = [AVPlayerLayer layer];
    _playerLayer.videoGravity = AVLayerVideoGravityResizeAspect;
    _playerLayer.backgroundColor = UIColor.blackColor.CGColor;
    [self.layer addSublayer:_playerLayer];
    [[NSNotificationCenter defaultCenter] addObserver:self selector:@selector(appWillResign) name:UIApplicationWillResignActiveNotification object:nil];
    [[NSNotificationCenter defaultCenter] addObserver:self selector:@selector(appDidActivate) name:UIApplicationDidBecomeActiveNotification object:nil];
  }
  return self;
}

- (void)layoutSubviews {
  [super layoutSubviews];
  _playerLayer.frame = self.bounds;
}

- (void)didSetProps:(NSArray<NSString *> *)changedProps {
  [super didSetProps:changedProps];
  [[TurboVideoRegistry shared] registerView:self];
  [self applyGravity];
  [self applyAudio];
  [self applyRate];
  if (_sourceDirty && self.sourceUri.length > 0) {
    _sourceDirty = NO;
    [self openSource];
  }
  [self applyPaused:self.paused];
  [self applyTextTrack];
  [self applyAudioTrack];
  [self applyMirror];
  [self applyKeepAwake];
  [self updatePipAuto];
  _player.allowsExternalPlayback = self.allowsExternalPlayback;
}

- (void)setSourceUri:(NSString *)sourceUri {
  if ((_sourceUri == nil && sourceUri == nil) || [_sourceUri isEqualToString:sourceUri]) {
    return;
  }
  _sourceUri = [sourceUri copy];
  _sourceDirty = YES;
  _readyEmitted = NO;
  _endedEmitted = NO;
  _ignoreCache = NO;
}

- (void)setSourceHeaders:(NSString *)sourceHeaders {
  if ((_sourceHeaders == nil && sourceHeaders == nil) || [_sourceHeaders isEqualToString:sourceHeaders]) {
    return;
  }
  _sourceHeaders = [sourceHeaders copy];
  _sourceDirty = YES;
}

- (void)setSourceType:(NSString *)sourceType {
  NSString *next = sourceType ?: @"auto";
  if ([_sourceType isEqualToString:next]) {
    return;
  }
  _sourceType = [next copy];
  _sourceDirty = YES;
}

- (void)setResizeMode:(NSString *)resizeMode {
  _resizeMode = resizeMode ?: @"contain";
  [self applyGravity];
}

- (void)setCacheEnabled:(BOOL)cacheEnabled {
  if (_cacheEnabled == cacheEnabled) {
    return;
  }
  _cacheEnabled = cacheEnabled;
  _sourceDirty = YES;
}

- (void)dealloc {
  [[NSNotificationCenter defaultCenter] removeObserver:self];
  [[TurboVideoRegistry shared] unregisterView:self];
  [self teardownPlayer];
}

- (void)selectAudioTrack:(NSInteger)index {
  self.selectedAudioTrack = index;
  [self applyAudioTrack];
}

- (double)currentPositionMs {
  Float64 seconds = CMTimeGetSeconds(_player.currentTime);
  if (!isfinite(seconds) || seconds < 0) return 0;
  return seconds * 1000.0;
}

- (NSString *)captureFrameDataUri {
  return [self thumbnailAtMs:[self currentPositionMs]];
}

- (NSString *)thumbnailAtMs:(double)positionMs {
  AVAsset *asset = _player.currentItem.asset;
  if (asset == nil) {
    return nil;
  }
  AVAssetImageGenerator *generator = [[AVAssetImageGenerator alloc] initWithAsset:asset];
  generator.appliesPreferredTrackTransform = YES;
  generator.maximumSize = CGSizeMake(640, 360);
  generator.requestedTimeToleranceBefore = kCMTimeZero;
  generator.requestedTimeToleranceAfter = kCMTimeZero;
  NSError *error = nil;
  CGImageRef image = [generator copyCGImageAtTime:CMTimeMakeWithSeconds(MAX(0, positionMs) / 1000.0, NSEC_PER_SEC)
                                       actualTime:NULL
                                            error:&error];
  if (!image) {
    return nil;
  }
  UIImage *ui = [UIImage imageWithCGImage:image];
  CGImageRelease(image);
  NSData *jpeg = UIImageJPEGRepresentation(ui, 0.82);
  if (!jpeg) return nil;
  return [NSString stringWithFormat:@"data:image/jpeg;base64,%@", [jpeg base64EncodedStringWithOptions:0]];
}

- (NSDictionary *)metrics {
  AVPlayerItemAccessLogEvent *event = _player.currentItem.accessLog.events.lastObject;
  CGSize size = _player.currentItem.presentationSize;
  Float64 duration = CMTimeGetSeconds(_player.currentItem.duration);
  if (!isfinite(duration) || duration < 0) duration = 0;
  return @{
    @"positionMs": @([self currentPositionMs]),
    @"durationMs": @(duration * 1000.0),
    @"bufferedPositionMs": @([self bufferedEndMs]),
    @"bandwidthBps": @(event.observedBitrate),
    @"droppedFrames": @(event.numberOfDroppedVideoFrames),
    @"bitrate": @(event.indicatedBitrate),
    @"width": @((int)size.width),
    @"height": @((int)size.height),
    @"fromCache": @(_fromCache),
    @"isLive": @(duration <= 0),
    @"stallCount": @(_stallCount),
  };
}

- (double)bufferedEndMs {
  double bufferedEnd = [self currentPositionMs] / 1000.0;
  for (NSValue *value in _player.currentItem.loadedTimeRanges) {
    CMTimeRange range = value.CMTimeRangeValue;
    double end = CMTimeGetSeconds(CMTimeRangeGetEnd(range));
    if (isfinite(end) && end > bufferedEnd) bufferedEnd = end;
  }
  return bufferedEnd * 1000.0;
}

- (void)seekToMs:(double)positionMs {
  if (_player == nil) {
    return;
  }
  _endedEmitted = NO;
  if (self.clipStartMs >= 0) positionMs = MAX(positionMs, self.clipStartMs);
  if (self.clipEndMs > 0) positionMs = MIN(positionMs, self.clipEndMs);
  Float64 seconds = MAX(0, positionMs / 1000.0);
  CMTime target = CMTimeMakeWithSeconds(seconds, NSEC_PER_SEC);
  CMTime tolerance = self.seekToleranceMs <= 0
    ? kCMTimeZero
    : CMTimeMakeWithSeconds(self.seekToleranceMs / 1000.0, NSEC_PER_SEC);
  __weak TurboVideoView *weakSelf = self;
  [_player seekToTime:target toleranceBefore:tolerance toleranceAfter:tolerance completionHandler:^(BOOL finished) {
    TurboVideoView *selfRef = weakSelf;
    if (selfRef == nil) {
      return;
    }
    Float64 actual = CMTimeGetSeconds(selfRef->_player.currentTime);
    if (!isfinite(actual) || actual < 0) {
      actual = seconds;
    }
    if (selfRef.onVideoSeek) {
      selfRef.onVideoSeek(@{@"positionMs": @(actual * 1000.0)});
    }
  }];
}

- (void)enterPip {
  [self setupPip];
  if (_pipController.pictureInPicturePossible && !_pipController.pictureInPictureActive) {
    [_pipController startPictureInPicture];
  } else if (![AVPictureInPictureController isPictureInPictureSupported]) {
    [self emitError:@"PIP" message:@"Picture-in-picture is not supported on this device"];
  }
}

- (void)exitPip {
  if (_pipController.pictureInPictureActive) {
    [_pipController stopPictureInPicture];
  }
}

- (void)reload {
  _ignoreCache = NO;
  _readyEmitted = NO;
  _endedEmitted = NO;
  _sourceDirty = YES;
  [self openSource];
}

- (void)applyPaused:(BOOL)paused {
  self.paused = paused;
  if (_player == nil) {
    return;
  }
  if (paused) {
    [_player pause];
  } else {
    [self activateSession];
    _player.rate = self.rate > 0 ? self.rate : 1;
  }
  [self emitPlaybackEnded:NO];
  [self applyKeepAwake];
}

#pragma mark - Source

- (void)openSource {
  NSString *uri = self.sourceUri;
  if (uri.length == 0) {
    return;
  }
  NSURL *url = [NSURL URLWithString:uri];
  if (url == nil) {
    [self emitError:@"SOURCE" message:@"Invalid video URL"];
    return;
  }
  NSString *type = self.sourceType.lowercaseString ?: @"auto";
  BOOL dash = [type isEqualToString:@"dash"] || [uri.lowercaseString containsString:@".mpd"];
  if (dash) {
    [self emitError:@"DASH" message:@"DASH is played on Android. Use HLS on iOS."];
    return;
  }
  [self teardownPlayer];
  [self activateSession];
  NSDictionary *headers = [self parsedHeaders];
  BOOL hls = [type isEqualToString:@"hls"] || [uri.lowercaseString containsString:@".m3u8"];
  BOOL useCache = self.cacheEnabled && !_ignoreCache;
  AVURLAsset *asset = nil;
  _fromCache = NO;
  if (useCache && hls) {
    asset = [[TurboVideoCache shared] hlsAssetForURL:url headers:headers];
  } else if (useCache) {
    NSURL *local = [[TurboVideoCache shared] completedFileForURL:url];
    if (local) {
      asset = [AVURLAsset URLAssetWithURL:local options:nil];
      _fromCache = YES;
    } else {
      asset = [self remoteAsset:url headers:headers];
      [[TurboVideoCache shared] downloadURL:url headers:headers];
    }
  } else {
    asset = [self remoteAsset:url headers:headers];
  }
  AVPlayerItem *item = [AVPlayerItem playerItemWithAsset:asset];
  item.preferredForwardBufferDuration = MAX(0, self.maxBufferMs / 1000.0);
  [self applyBitrateToItem:item];
  _player = [AVPlayer playerWithPlayerItem:item];
  _player.automaticallyWaitsToMinimizeStalling = YES;
  _player.actionAtItemEnd = AVPlayerActionAtItemEndPause;
  _playerLayer.player = _player;
  [self observeItem:item];
  [self installProgressObserver];
  if (self.startPositionMs > 500) {
    [self seekToMs:self.startPositionMs];
  }
  [self applyAudio];
  [self applyPaused:self.paused];
  [self loadVariantsForURL:url headers:headers];
  if (_fromCache && self.onVideoCache) {
    self.onVideoCache(@{@"bytesUsed": @(0), @"fromCache": @YES});
  }
}

- (AVURLAsset *)remoteAsset:(NSURL *)url headers:(NSDictionary *)headers {
  NSDictionary *options = headers.count ? @{@"AVURLAssetHTTPHeaderFieldsKey": headers} : @{};
  return [AVURLAsset URLAssetWithURL:url options:options];
}

- (void)teardownPlayer {
  if (_timeObserver && _player) {
    [_player removeTimeObserver:_timeObserver];
  }
  _timeObserver = nil;
  if (_observedItem) {
    @try {
      [_observedItem removeObserver:self forKeyPath:@"status"];
      [_observedItem removeObserver:self forKeyPath:@"loadedTimeRanges"];
    } @catch (__unused NSException *exception) {
    }
    [[NSNotificationCenter defaultCenter] removeObserver:self name:AVPlayerItemDidPlayToEndTimeNotification object:_observedItem];
    [[NSNotificationCenter defaultCenter] removeObserver:self name:AVPlayerItemFailedToPlayToEndTimeNotification object:_observedItem];
  }
  _observedItem = nil;
  if (_observingDisplay) {
    @try {
      [_playerLayer removeObserver:self forKeyPath:@"readyForDisplay"];
    } @catch (__unused NSException *exception) {
    }
    _observingDisplay = NO;
  }
  [_player pause];
  _playerLayer.player = nil;
  _player = nil;
  _pipController = nil;
}

- (void)observeItem:(AVPlayerItem *)item {
  _observedItem = item;
  [item addObserver:self forKeyPath:@"status" options:NSKeyValueObservingOptionNew context:nil];
  [item addObserver:self forKeyPath:@"loadedTimeRanges" options:NSKeyValueObservingOptionNew context:nil];
  [_playerLayer addObserver:self forKeyPath:@"readyForDisplay" options:NSKeyValueObservingOptionNew context:nil];
  _observingDisplay = YES;
  [[NSNotificationCenter defaultCenter] addObserver:self selector:@selector(itemDidEnd:) name:AVPlayerItemDidPlayToEndTimeNotification object:item];
  [[NSNotificationCenter defaultCenter] addObserver:self selector:@selector(itemFailed:) name:AVPlayerItemFailedToPlayToEndTimeNotification object:item];
}

- (void)installProgressObserver {
  Float64 seconds = MAX(0.1, self.progressIntervalMs / 1000.0);
  __weak TurboVideoView *weakSelf = self;
  _timeObserver = [_player addPeriodicTimeObserverForInterval:CMTimeMakeWithSeconds(seconds, NSEC_PER_SEC)
                                                        queue:dispatch_get_main_queue()
                                                   usingBlock:^(__unused CMTime time) {
    [weakSelf emitProgress];
  }];
}

- (void)observeValueForKeyPath:(NSString *)keyPath ofObject:(id)object change:(NSDictionary *)change context:(void *)context {
  if ([keyPath isEqualToString:@"status"]) {
    AVPlayerItem *item = _player.currentItem;
    if (item.status == AVPlayerItemStatusReadyToPlay) {
      [self emitLoad];
      [self applyTextTrack];
    } else if (item.status == AVPlayerItemStatusFailed) {
      if (self.cacheEnabled && !_ignoreCache) {
        _ignoreCache = YES;
        __weak TurboVideoView *weakSelf = self;
        dispatch_async(dispatch_get_main_queue(), ^{
          [weakSelf openSource];
        });
        return;
      }
      [self emitError:@"PLAYBACK" message:item.error.localizedDescription ?: @"Playback failed"];
    }
  } else if ([keyPath isEqualToString:@"readyForDisplay"]) {
    if (_playerLayer.readyForDisplay && !_readyEmitted) {
      _readyEmitted = YES;
      if (self.onVideoReady) {
        self.onVideoReady(@{@"ready": @YES});
      }
    }
  } else if ([keyPath isEqualToString:@"loadedTimeRanges"]) {
    [self emitProgress];
  }
  AVPlayerTimeControlStatus status = _player.timeControlStatus;
  if (status == AVPlayerTimeControlStatusWaitingToPlayAtSpecifiedRate) {
    if (_stallStarted <= 0) {
      _stallStarted = CACurrentMediaTime();
      _stallCount += 1;
      if (self.onVideoMetrics) {
        self.onVideoMetrics(@{
          @"droppedFrames": @(_player.currentItem.accessLog.events.lastObject.numberOfDroppedVideoFrames),
          @"stallCount": @(_stallCount),
          @"bandwidthBps": @(_player.currentItem.accessLog.events.lastObject.observedBitrate),
        });
      }
    }
    if (self.onVideoBuffer) {
      self.onVideoBuffer(@{@"isBuffering": @YES});
    }
    if (self.adaptiveOnStall && self.selectedTrack < 0 && CACurrentMediaTime() - _stallStarted > 2.5) {
      double current = self.maxBitrate > 0 ? self.maxBitrate : 1_200_000;
      _stallCap = MAX(200000, (NSInteger)(current * 0.6));
      [self applyBitrateToItem:_player.currentItem];
      _stallStarted = CACurrentMediaTime();
    }
  } else if (status == AVPlayerTimeControlStatusPlaying) {
    _stallStarted = 0;
    if (self.onVideoBuffer) {
      self.onVideoBuffer(@{@"isBuffering": @NO});
    }
  }
}

- (void)itemDidEnd:(NSNotification *)notification {
  if (self.repeat) {
    [_player seekToTime:kCMTimeZero];
    [self applyPaused:NO];
    return;
  }
  if (!_endedEmitted) {
    _endedEmitted = YES;
    self.paused = YES;
    if (self.onVideoEnd) {
      self.onVideoEnd(@{@"ended": @YES});
    }
    [self emitPlaybackEnded:YES];
  }
}

- (void)itemFailed:(NSNotification *)notification {
  NSError *error = notification.userInfo[AVPlayerItemFailedToPlayToEndTimeErrorKey];
  [self emitError:@"PLAYBACK" message:error.localizedDescription ?: @"Playback failed"];
}

#pragma mark - Playback settings

- (void)applyGravity {
  if ([self.resizeMode isEqualToString:@"cover"]) {
    _playerLayer.videoGravity = AVLayerVideoGravityResizeAspectFill;
  } else if ([self.resizeMode isEqualToString:@"stretch"]) {
    _playerLayer.videoGravity = AVLayerVideoGravityResize;
  } else {
    _playerLayer.videoGravity = AVLayerVideoGravityResizeAspect;
  }
}

- (void)applyAudio {
  if (_player == nil) {
    return;
  }
  _player.muted = self.muted || self.volume <= 0;
  _player.volume = MIN(1, MAX(0, self.volume));
}

- (void)applyRate {
  if (_player == nil || self.paused) {
    return;
  }
  _player.rate = self.rate > 0 ? self.rate : 1;
}

- (void)setRate:(float)rate {
  _rate = rate;
  [self applyRate];
}

- (void)setVolume:(float)volume {
  _volume = volume;
  [self applyAudio];
}

- (void)setMuted:(BOOL)muted {
  _muted = muted;
  [self applyAudio];
}

- (void)setMaxBitrate:(double)maxBitrate {
  _maxBitrate = maxBitrate;
  [self applyBitrateToItem:_player.currentItem];
}

- (void)setDataSaver:(BOOL)dataSaver {
  _dataSaver = dataSaver;
  [self applyBitrateToItem:_player.currentItem];
}

- (void)setSelectedTrack:(NSInteger)selectedTrack {
  _selectedTrack = selectedTrack;
  if (selectedTrack >= 0 && selectedTrack < (NSInteger)_videoTracks.count) {
    NSDictionary *track = _videoTracks[selectedTrack];
    self.maxBitrate = [track[@"bitrate"] doubleValue];
    _stallCap = 0;
  }
  [self applyBitrateToItem:_player.currentItem];
}

- (void)applyBitrateToItem:(AVPlayerItem *)item {
  if (item == nil) {
    return;
  }
  double cap = 0;
  if (self.dataSaver && self.maxBitrate <= 0) {
    cap = 450000;
  } else if (self.maxBitrate > 0) {
    cap = self.maxBitrate;
  }
  if (_stallCap > 0 && (cap == 0 || _stallCap < cap)) {
    cap = _stallCap;
  }
  item.preferredPeakBitRate = cap;
  if (self.dataSaver) {
    item.preferredMaximumResolution = CGSizeMake(854, 480);
  } else {
    item.preferredMaximumResolution = CGSizeZero;
  }
}

- (void)applyTextTrack {
  AVPlayerItem *item = _player.currentItem;
  if (item == nil || item.status != AVPlayerItemStatusReadyToPlay) {
    return;
  }
  AVMediaSelectionGroup *group = [item.asset mediaSelectionGroupForMediaCharacteristic:AVMediaCharacteristicLegible];
  if (group == nil) {
    return;
  }
  if (self.selectedTextTrack < 0) {
    [item selectMediaOption:nil inMediaSelectionGroup:group];
    return;
  }
  NSArray<AVMediaSelectionOption *> *options = group.options;
  if (self.selectedTextTrack < (NSInteger)options.count) {
    [item selectMediaOption:options[self.selectedTextTrack] inMediaSelectionGroup:group];
  }
}

- (void)setSelectedTextTrack:(NSInteger)selectedTextTrack {
  _selectedTextTrack = selectedTextTrack;
  [self applyTextTrack];
}

- (void)applyAudioTrack {
  AVPlayerItem *item = _player.currentItem;
  if (item == nil || item.status != AVPlayerItemStatusReadyToPlay) {
    return;
  }
  AVMediaSelectionGroup *group = [item.asset mediaSelectionGroupForMediaCharacteristic:AVMediaCharacteristicAudible];
  if (group == nil) {
    return;
  }
  if (self.selectedAudioTrack < 0) {
    [item selectMediaOptionAutomaticallyInMediaSelectionGroup:group];
    return;
  }
  NSArray<AVMediaSelectionOption *> *options = group.options;
  if (self.selectedAudioTrack < (NSInteger)options.count) {
    [item selectMediaOption:options[self.selectedAudioTrack] inMediaSelectionGroup:group];
  }
}

- (void)setSelectedAudioTrack:(NSInteger)selectedAudioTrack {
  _selectedAudioTrack = selectedAudioTrack;
  [self applyAudioTrack];
}

- (void)setAllowsExternalPlayback:(BOOL)allowsExternalPlayback {
  _allowsExternalPlayback = allowsExternalPlayback;
  _player.allowsExternalPlayback = allowsExternalPlayback;
}

- (void)setMirror:(BOOL)mirror {
  _mirror = mirror;
  [self applyMirror];
}

- (void)applyMirror {
  _playerLayer.transform = self.mirror ? CATransform3DMakeScale(-1, 1, 1) : CATransform3DIdentity;
}

- (void)applyKeepAwake {
  [UIApplication sharedApplication].idleTimerDisabled = self.preventsDisplaySleep && !self.paused;
}

- (void)setPreventsDisplaySleep:(BOOL)preventsDisplaySleep {
  _preventsDisplaySleep = preventsDisplaySleep;
  [self applyKeepAwake];
}

- (void)activateSession {
  AVAudioSession *session = [AVAudioSession sharedInstance];
  AVAudioSessionCategoryOptions options = 0;
  if ([self.mixWithOthers isEqualToString:@"mix"]) {
    options |= AVAudioSessionCategoryOptionMixWithOthers;
  } else if ([self.mixWithOthers isEqualToString:@"duck"]) {
    options |= AVAudioSessionCategoryOptionDuckOthers;
  }
  NSError *error = nil;
  if ([self.ignoreSilentSwitch isEqualToString:@"obey"]) {
    [session setCategory:AVAudioSessionCategoryAmbient withOptions:options error:&error];
  } else {
    [session setCategory:AVAudioSessionCategoryPlayback mode:AVAudioSessionModeMoviePlayback options:options error:&error];
  }
  [session setActive:YES error:nil];
}

#pragma mark - Picture in picture

- (void)setupPip {
  if (_pipController || _playerLayer.player == nil) {
    return;
  }
  if (![AVPictureInPictureController isPictureInPictureSupported]) {
    return;
  }
  _pipController = [[AVPictureInPictureController alloc] initWithPlayerLayer:_playerLayer];
  _pipController.delegate = (id<AVPictureInPictureControllerDelegate>)self;
  [self updatePipAuto];
}

- (void)updatePipAuto {
  if (@available(iOS 14.2, *)) {
    _pipController.canStartPictureInPictureAutomaticallyFromInline = self.autoPip;
  }
}

- (void)setAutoPip:(BOOL)autoPip {
  _autoPip = autoPip;
  [self updatePipAuto];
}

- (void)appWillResign {
  if (self.autoPip && !self.paused) {
    [self enterPip];
  } else if (!self.playInBackground && !self.paused) {
    _pausedByBackground = YES;
    [_player pause];
  }
}

- (void)appDidActivate {
  if (_pausedByBackground && !self.paused) {
    _pausedByBackground = NO;
    [self applyPaused:NO];
  }
}

- (void)pictureInPictureControllerDidStartPictureInPicture:(AVPictureInPictureController *)pictureInPictureController {
  if (self.onVideoPipChange) {
    self.onVideoPipChange(@{@"isInPip": @YES});
  }
}

- (void)pictureInPictureControllerDidStopPictureInPicture:(AVPictureInPictureController *)pictureInPictureController {
  if (self.onVideoPipChange) {
    self.onVideoPipChange(@{@"isInPip": @NO});
  }
}

#pragma mark - Events

- (void)emitLoad {
  AVPlayerItem *item = _player.currentItem;
  Float64 duration = CMTimeGetSeconds(item.duration);
  if (!isfinite(duration) || duration < 0) {
    duration = 0;
  }
  CGSize size = item.presentationSize;
  NSArray *textTracks = [self textTrackPayload:item];
  _audioTracks = [self audioTrackPayload:item];
  if (self.onVideoLoad) {
    self.onVideoLoad(@{
      @"durationMs": @(duration * 1000.0),
      @"width": @((int)size.width),
      @"height": @((int)size.height),
      @"videoTracksJson": [self json:_videoTracks ?: @[]],
      @"textTracksJson": [self json:textTracks],
      @"audioTracksJson": [self json:_audioTracks ?: @[]],
      @"isLive": @(duration <= 0),
    });
  }
  [self emitBandwidth];
  [self applyAudioTrack];
}

- (void)emitProgress {
  AVPlayerItem *item = _player.currentItem;
  if (item == nil || self.onVideoProgress == nil) {
    return;
  }
  Float64 position = CMTimeGetSeconds(_player.currentTime);
  Float64 duration = CMTimeGetSeconds(item.duration);
  if (!isfinite(position) || position < 0) position = 0;
  if (!isfinite(duration) || duration < 0) duration = 0;
  if (self.clipEndMs > 0 && position * 1000.0 >= self.clipEndMs) {
    if (self.repeat && self.clipStartMs >= 0) {
      [self seekToMs:self.clipStartMs];
    } else if (!_endedEmitted) {
      _endedEmitted = YES;
      self.paused = YES;
      [_player pause];
      if (self.onVideoEnd) self.onVideoEnd(@{@"ended": @YES});
      [self emitPlaybackEnded:YES];
    }
  }
  NSMutableArray *ranges = [NSMutableArray array];
  double bufferedEnd = position;
  for (NSValue *value in item.loadedTimeRanges) {
    CMTimeRange range = value.CMTimeRangeValue;
    double start = CMTimeGetSeconds(range.start);
    double end = CMTimeGetSeconds(CMTimeRangeGetEnd(range));
    if (!isfinite(start) || !isfinite(end)) {
      continue;
    }
    [ranges addObject:@{@"startMs": @(start * 1000.0), @"endMs": @(end * 1000.0)}];
    if (end > bufferedEnd) {
      bufferedEnd = end;
    }
  }
  double liveOffset = duration > 0 ? MAX(0, (duration - position) * 1000.0) : 0;
  self.onVideoProgress(@{
    @"positionMs": @(position * 1000.0),
    @"durationMs": @(duration * 1000.0),
    @"bufferedPositionMs": @(bufferedEnd * 1000.0),
    @"bufferedJson": [self json:ranges],
    @"liveOffsetMs": @(liveOffset),
  });
  [self emitBandwidth];
  if (self.onVideoExternalPlayback) {
    self.onVideoExternalPlayback(@{
      @"active": @(_player.isExternalPlaybackActive),
      @"deviceName": _player.isExternalPlaybackActive ? @"AirPlay" : @"",
    });
  }
}

- (void)emitBandwidth {
  AVPlayerItemAccessLogEvent *event = _player.currentItem.accessLog.events.lastObject;
  CGSize size = _player.currentItem.presentationSize;
  if (self.onVideoBandwidth) {
    self.onVideoBandwidth(@{
      @"bitrateEstimate": @(event.observedBitrate),
      @"width": @((int)size.width),
      @"height": @((int)size.height),
      @"bitrate": @((int)event.indicatedBitrate),
    });
  }
}

- (void)emitPlaybackEnded:(BOOL)ended {
  if (self.onVideoPlaybackState) {
    self.onVideoPlaybackState(@{@"paused": @(self.paused), @"ended": @(ended)});
  }
}

- (void)emitError:(NSString *)code message:(NSString *)message {
  if (self.onVideoError) {
    self.onVideoError(@{@"code": code ?: @"ERROR", @"message": message ?: @"Playback error"});
  }
}

- (NSArray *)textTrackPayload:(AVPlayerItem *)item {
  AVMediaSelectionGroup *group = [item.asset mediaSelectionGroupForMediaCharacteristic:AVMediaCharacteristicLegible];
  NSMutableArray *tracks = [NSMutableArray array];
  [group.options enumerateObjectsUsingBlock:^(AVMediaSelectionOption *option, NSUInteger idx, BOOL *stop) {
    [tracks addObject:@{
      @"index": @(idx),
      @"label": option.displayName ?: @"Subtitles",
      @"language": option.locale.localeIdentifier ?: @"",
      @"sideloaded": @NO,
    }];
  }];
  return tracks;
}

- (NSArray *)audioTrackPayload:(AVPlayerItem *)item {
  AVMediaSelectionGroup *group = [item.asset mediaSelectionGroupForMediaCharacteristic:AVMediaCharacteristicAudible];
  NSMutableArray *tracks = [NSMutableArray array];
  [group.options enumerateObjectsUsingBlock:^(AVMediaSelectionOption *option, NSUInteger idx, BOOL *stop) {
    [tracks addObject:@{
      @"index": @(idx),
      @"label": option.displayName ?: [NSString stringWithFormat:@"Audio %lu", (unsigned long)idx + 1],
      @"language": option.locale.localeIdentifier ?: @"",
      @"channels": @2,
    }];
  }];
  return tracks;
}

- (void)loadVariantsForURL:(NSURL *)url headers:(NSDictionary *)headers {
  if (![url.absoluteString.lowercaseString containsString:@".m3u8"] && ![self.sourceType.lowercaseString isEqualToString:@"hls"]) {
    _videoTracks = @[];
    return;
  }
  __weak TurboVideoView *weakSelf = self;
  dispatch_async(dispatch_get_global_queue(QOS_CLASS_UTILITY, 0), ^{
    NSMutableURLRequest *request = [NSMutableURLRequest requestWithURL:url];
    [headers enumerateKeysAndObjectsUsingBlock:^(id key, id obj, BOOL *stop) {
      if ([key isKindOfClass:[NSString class]] && [obj isKindOfClass:[NSString class]]) {
        [request setValue:obj forHTTPHeaderField:key];
      }
    }];
    __block NSData *data = nil;
    dispatch_semaphore_t gate = dispatch_semaphore_create(0);
    [[[NSURLSession sharedSession] dataTaskWithRequest:request
                                     completionHandler:^(NSData *received, __unused NSURLResponse *response, __unused NSError *taskError) {
      data = received;
      dispatch_semaphore_signal(gate);
    }] resume];
    dispatch_semaphore_wait(gate, dispatch_time(DISPATCH_TIME_NOW, 15 * NSEC_PER_SEC));
    NSString *body = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
    NSMutableArray *tracks = [NSMutableArray array];
    [body enumerateLinesUsingBlock:^(NSString *line, BOOL *stop) {
      if (![line containsString:@"EXT-X-STREAM-INF"]) {
        return;
      }
      NSInteger bandwidth = [self numberIn:line key:@"BANDWIDTH="];
      NSInteger width = 0;
      NSInteger height = 0;
      NSRange res = [line rangeOfString:@"RESOLUTION="];
      if (res.location != NSNotFound) {
        NSString *tail = [line substringFromIndex:res.location + res.length];
        NSArray *parts = [[tail componentsSeparatedByString:@","] firstObject];
        NSArray *wh = [[parts description] componentsSeparatedByString:@"x"];
        if (wh.count == 2) {
          width = [wh[0] integerValue];
          height = [wh[1] integerValue];
        }
      }
      [tracks addObject:@{
        @"index": @(tracks.count),
        @"width": @(width),
        @"height": @(height),
        @"bitrate": @(bandwidth),
        @"codec": @"",
        @"label": height > 0 ? [NSString stringWithFormat:@"%ldp", (long)height] : [NSString stringWithFormat:@"%ld kbps", (long)(bandwidth / 1000)],
      }];
    }];
    dispatch_async(dispatch_get_main_queue(), ^{
      TurboVideoView *selfRef = weakSelf;
      if (selfRef == nil) {
        return;
      }
      selfRef->_videoTracks = tracks;
      [selfRef emitLoad];
    });
  });
}

- (NSInteger)numberIn:(NSString *)line key:(NSString *)key {
  NSRange range = [line rangeOfString:key];
  if (range.location == NSNotFound) {
    return 0;
  }
  NSString *tail = [line substringFromIndex:range.location + range.length];
  NSCharacterSet *digits = [NSCharacterSet decimalDigitCharacterSet];
  NSMutableString *value = [NSMutableString string];
  for (NSUInteger i = 0; i < tail.length; i++) {
    unichar character = [tail characterAtIndex:i];
    if (![digits characterIsMember:character]) {
      break;
    }
    [value appendFormat:@"%C", character];
  }
  return value.integerValue;
}

- (NSDictionary *)parsedHeaders {
  if (self.sourceHeaders.length == 0) {
    return @{};
  }
  NSData *data = [self.sourceHeaders dataUsingEncoding:NSUTF8StringEncoding];
  id json = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
  return [json isKindOfClass:[NSDictionary class]] ? json : @{};
}

- (NSString *)json:(id)object {
  if (![NSJSONSerialization isValidJSONObject:object]) {
    return @"[]";
  }
  NSData *data = [NSJSONSerialization dataWithJSONObject:object options:0 error:nil];
  return [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding] ?: @"[]";
}

@end
