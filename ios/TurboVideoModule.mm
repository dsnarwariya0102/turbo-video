#import "TurboVideoModule.h"
#import "TurboVideoView.h"
#import "TurboVideoRegistry.h"
#import "TurboVideoCache.h"
#import "TurboVideoOffline.h"

@implementation TurboVideoModule

RCT_EXPORT_MODULE(TurboVideoModule)

+ (BOOL)requiresMainQueueSetup {
  return NO;
}

RCT_EXPORT_METHOD(seekTo:(double)reactTag positionMs:(double)positionMs) {
  dispatch_async(dispatch_get_main_queue(), ^{
    [[self viewForTag:reactTag] seekToMs:positionMs];
  });
}

RCT_EXPORT_METHOD(stepBy:(double)reactTag deltaMs:(double)deltaMs) {
  dispatch_async(dispatch_get_main_queue(), ^{
    TurboVideoView *view = [self viewForTag:reactTag];
    double next = MAX(0, [view currentPositionMs] + deltaMs);
    [view seekToMs:next];
  });
}

RCT_EXPORT_METHOD(enterPictureInPicture:(double)reactTag) {
  dispatch_async(dispatch_get_main_queue(), ^{
    [[self viewForTag:reactTag] enterPip];
  });
}

RCT_EXPORT_METHOD(exitPictureInPicture:(double)reactTag) {
  dispatch_async(dispatch_get_main_queue(), ^{
    [[self viewForTag:reactTag] exitPip];
  });
}

RCT_EXPORT_METHOD(reload:(double)reactTag) {
  dispatch_async(dispatch_get_main_queue(), ^{
    [[self viewForTag:reactTag] reload];
  });
}

RCT_EXPORT_METHOD(setFullscreen:(double)reactTag enabled:(BOOL)enabled) {
}

RCT_EXPORT_METHOD(selectAudioTrack:(double)reactTag index:(double)index) {
  dispatch_async(dispatch_get_main_queue(), ^{
    [[self viewForTag:reactTag] selectAudioTrack:(NSInteger)index];
  });
}

RCT_EXPORT_METHOD(setClipRange:(double)reactTag startMs:(double)startMs endMs:(double)endMs) {
  dispatch_async(dispatch_get_main_queue(), ^{
    [[self viewForTag:reactTag] setClipStartMs:startMs];
    [[self viewForTag:reactTag] setClipEndMs:endMs];
  });
}

RCT_EXPORT_METHOD(setAllowsExternalPlayback:(double)reactTag enabled:(BOOL)enabled) {
  dispatch_async(dispatch_get_main_queue(), ^{
    [[self viewForTag:reactTag] setAllowsExternalPlayback:enabled];
  });
}

RCT_EXPORT_METHOD(captureFrame:(double)reactTag
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject) {
  dispatch_async(dispatch_get_main_queue(), ^{
    NSString *frame = [[self viewForTag:reactTag] captureFrameDataUri];
    if (frame.length) {
      resolve(frame);
    } else {
      reject(@"CAPTURE", @"Unable to capture frame", nil);
    }
  });
}

RCT_EXPORT_METHOD(getThumbnailAt:(double)reactTag
                  positionMs:(double)positionMs
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject) {
  dispatch_async(dispatch_get_main_queue(), ^{
    NSString *thumb = [[self viewForTag:reactTag] thumbnailAtMs:positionMs];
    if (thumb.length) {
      resolve(thumb);
    } else {
      reject(@"THUMB", @"Unable to create thumbnail", nil);
    }
  });
}

RCT_EXPORT_METHOD(getMetrics:(double)reactTag
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject) {
  dispatch_async(dispatch_get_main_queue(), ^{
    NSDictionary *metrics = [[self viewForTag:reactTag] metrics];
    if (metrics) {
      resolve(metrics);
    } else {
      reject(@"METRICS", @"Player not found", nil);
    }
  });
}

RCT_EXPORT_METHOD(preload:(NSString *)uri
                  headersJson:(NSString *)headersJson
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject) {
  NSURL *url = [NSURL URLWithString:uri ?: @""];
  if (url == nil) {
    reject(@"PRELOAD", @"Invalid URL", nil);
    return;
  }
  NSDictionary *headers = [self headersFrom:headersJson];
  if ([uri.lowercaseString containsString:@".m3u8"]) {
    [[TurboVideoCache shared] hlsAssetForURL:url headers:headers];
  }
  [[TurboVideoCache shared] downloadURL:url headers:headers];
  resolve(@YES);
}

RCT_EXPORT_METHOD(clearCache:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject) {
  [[TurboVideoCache shared] clear];
  resolve(@YES);
}

RCT_EXPORT_METHOD(getCacheStats:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject) {
  resolve([[TurboVideoCache shared] stats]);
}

RCT_EXPORT_METHOD(setCacheLimitMb:(double)limitMb) {
  [[TurboVideoCache shared] setLimitMb:(NSInteger)limitMb];
}

RCT_EXPORT_METHOD(downloadOffline:(NSString *)uri
                  headersJson:(NSString *)headersJson
                  title:(NSString *)title
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject) {
  NSURL *url = [NSURL URLWithString:uri ?: @""];
  if (!url) {
    reject(@"DOWNLOAD", @"Invalid URL", nil);
    return;
  }
  NSDictionary *item = [[TurboVideoOffline shared] enqueueURL:url headers:[self headersFrom:headersJson] title:title ?: @"Offline video"];
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.4 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
    resolve(item);
  });
}

RCT_EXPORT_METHOD(getDownloads:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject) {
  NSArray *items = [[TurboVideoOffline shared] downloads];
  NSData *data = [NSJSONSerialization dataWithJSONObject:items options:0 error:nil];
  resolve([[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding] ?: @"[]");
}

RCT_EXPORT_METHOD(removeDownload:(NSString *)downloadId
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject) {
  resolve(@([[TurboVideoOffline shared] removeDownload:downloadId ?: @""]));
}

RCT_EXPORT_METHOD(getOfflineLocalUri:(NSString *)downloadId
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject) {
  resolve([[TurboVideoOffline shared] localUriForId:downloadId ?: @""]);
}

- (NSDictionary *)headersFrom:(NSString *)headersJson {
  if (headersJson.length == 0) return @{};
  NSData *data = [headersJson dataUsingEncoding:NSUTF8StringEncoding];
  id json = data ? [NSJSONSerialization JSONObjectWithData:data options:0 error:nil] : nil;
  return [json isKindOfClass:[NSDictionary class]] ? json : @{};
}

- (TurboVideoView *)viewForTag:(double)reactTag {
  return [[TurboVideoRegistry shared] viewForTag:(NSInteger)llround(reactTag)];
}

#ifdef RCT_NEW_ARCH_ENABLED
- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params {
  return std::make_shared<facebook::react::NativeTurboVideoModuleSpecJSI>(params);
}
#endif

@end
