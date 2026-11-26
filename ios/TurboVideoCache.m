#import "TurboVideoCache.h"
#import <CommonCrypto/CommonDigest.h>

@implementation TurboVideoCache {
  dispatch_queue_t _queue;
  NSInteger _limitBytes;
  NSDictionary<NSString *, NSString *> *_headers;
}

+ (instancetype)shared {
  static TurboVideoCache *cache;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    cache = [TurboVideoCache new];
  });
  return cache;
}

- (instancetype)init {
  if (self = [super init]) {
    _queue = dispatch_queue_create("com.turbovideo.cache", DISPATCH_QUEUE_SERIAL);
    _limitBytes = 512 * 1024 * 1024;
    _headers = @{};
    [self ensureDirectory];
  }
  return self;
}

- (NSURL *)directory {
  NSURL *caches = [[[NSFileManager defaultManager] URLsForDirectory:NSCachesDirectory inDomains:NSUserDomainMask] firstObject];
  return [caches URLByAppendingPathComponent:@"turbo-video" isDirectory:YES];
}

- (void)ensureDirectory {
  [[NSFileManager defaultManager] createDirectoryAtURL:[self directory] withIntermediateDirectories:YES attributes:nil error:nil];
}

- (void)setLimitMb:(NSInteger)limitMb {
  if (limitMb > 0) {
    _limitBytes = MAX(32, limitMb) * 1024 * 1024;
  }
}

- (NSString *)hashFor:(NSString *)value {
  NSData *data = [value dataUsingEncoding:NSUTF8StringEncoding];
  unsigned char digest[CC_SHA256_DIGEST_LENGTH];
  CC_SHA256(data.bytes, (CC_LONG)data.length, digest);
  NSMutableString *hex = [NSMutableString stringWithCapacity:CC_SHA256_DIGEST_LENGTH * 2];
  for (int i = 0; i < CC_SHA256_DIGEST_LENGTH; i++) {
    [hex appendFormat:@"%02x", digest[i]];
  }
  return hex;
}

- (NSURL *)fileURLForRemote:(NSURL *)url extension:(NSString *)ext {
  NSString *name = [NSString stringWithFormat:@"%@.%@", [self hashFor:url.absoluteString], ext];
  return [[self directory] URLByAppendingPathComponent:name];
}

- (NSURL *)completedFileForURL:(NSURL *)url {
  NSString *ext = url.pathExtension.length ? url.pathExtension : @"mp4";
  NSURL *file = [self fileURLForRemote:url extension:ext];
  NSURL *mark = [file URLByAppendingPathExtension:@"done"];
  if ([[NSFileManager defaultManager] fileExistsAtPath:file.path] &&
      [[NSFileManager defaultManager] fileExistsAtPath:mark.path]) {
    return file;
  }
  return nil;
}

- (void)downloadURL:(NSURL *)url headers:(NSDictionary<NSString *, NSString *> *)headers {
  if ([self completedFileForURL:url] != nil) {
    return;
  }
  dispatch_async(_queue, ^{
    NSDictionary *saved = [self fetch:url headers:headers];
    NSData *data = saved[@"data"];
    if (data.length == 0) {
      return;
    }
    NSString *ext = url.pathExtension.length ? url.pathExtension : @"mp4";
    NSURL *file = [self fileURLForRemote:url extension:ext];
    [self evictIfNeeded:data.length];
    if ([data writeToURL:file atomically:YES]) {
      [@"1" writeToURL:[file URLByAppendingPathExtension:@"done"] atomically:YES encoding:NSUTF8StringEncoding error:nil];
    }
  });
}

- (AVURLAsset *)hlsAssetForURL:(NSURL *)url headers:(NSDictionary<NSString *, NSString *> *)headers {
  _headers = headers ?: @{};
  NSURL *custom = [self cacheURLForOriginal:url];
  AVURLAsset *asset = [AVURLAsset URLAssetWithURL:custom options:nil];
  [asset.resourceLoader setDelegate:self queue:_queue];
  return asset;
}

- (void)clear {
  [[NSFileManager defaultManager] removeItemAtURL:[self directory] error:nil];
  [self ensureDirectory];
}

- (NSDictionary *)stats {
  NSArray<NSURL *> *files = [[NSFileManager defaultManager] contentsOfDirectoryAtURL:[self directory]
                                                           includingPropertiesForKeys:@[NSURLFileSizeKey]
                                                                              options:NSDirectoryEnumerationSkipsHiddenFiles
                                                                                error:nil];
  long long used = 0;
  NSInteger count = 0;
  for (NSURL *file in files) {
    NSNumber *size = nil;
    [file getResourceValue:&size forKey:NSURLFileSizeKey error:nil];
    used += size.longLongValue;
    count += 1;
  }
  return @{
    @"bytesUsed": @(used),
    @"bytesLimit": @(_limitBytes),
    @"fileCount": @(count),
  };
}

#pragma mark - Resource loader

- (BOOL)resourceLoader:(AVAssetResourceLoader *)resourceLoader
    shouldWaitForLoadingOfRequestedResource:(AVAssetResourceLoadingRequest *)loadingRequest {
  dispatch_async(_queue, ^{
    [self fulfill:loadingRequest];
  });
  return YES;
}

- (void)resourceLoader:(AVAssetResourceLoader *)resourceLoader
    didCancelLoadingRequest:(AVAssetResourceLoadingRequest *)loadingRequest {
}

- (void)fulfill:(AVAssetResourceLoadingRequest *)loadingRequest {
  NSURL *requestURL = loadingRequest.request.URL;
  NSString *encoded = [requestURL.lastPathComponent.stringByDeletingPathExtension stringByRemovingPercentEncoding];
  NSString *originalString = [self decode:encoded];
  NSURL *original = originalString.length ? [NSURL URLWithString:originalString] : nil;
  if (original == nil) {
    [loadingRequest finishLoadingWithError:[NSError errorWithDomain:@"TurboVideo" code:-1 userInfo:@{NSLocalizedDescriptionKey: @"Bad cache URL"}]];
    return;
  }
  NSDictionary *result = [self fetch:original headers:_headers];
  NSData *data = result[@"data"];
  id rawError = result[@"error"];
  NSError *error = [rawError isKindOfClass:[NSError class]] ? rawError : nil;
  if (data.length == 0) {
    [loadingRequest finishLoadingWithError:error ?: [NSError errorWithDomain:@"TurboVideo" code:-2 userInfo:@{NSLocalizedDescriptionKey: @"Empty response"}]];
    return;
  }
  BOOL playlist = [original.pathExtension.lowercaseString isEqualToString:@"m3u8"] ||
                  [[[NSString alloc] initWithData:[data subdataWithRange:NSMakeRange(0, MIN(data.length, 16))] encoding:NSUTF8StringEncoding] containsString:@"#EXT"];
  if (playlist) {
    NSString *body = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding] ?: @"";
    NSString *rewritten = [self rewritePlaylist:body baseURL:original];
    data = [rewritten dataUsingEncoding:NSUTF8StringEncoding] ?: data;
  } else {
    NSURL *stored = [self fileURLForRemote:original extension:original.pathExtension.length ? original.pathExtension : @"bin"];
    if (![[NSFileManager defaultManager] fileExistsAtPath:stored.path]) {
      [self evictIfNeeded:data.length];
      [data writeToURL:stored atomically:YES];
    }
  }
  [self respond:loadingRequest data:data uti:[self utiForURL:original data:data]];
}

- (void)respond:(AVAssetResourceLoadingRequest *)loadingRequest data:(NSData *)data uti:(NSString *)uti {
  AVAssetResourceLoadingContentInformationRequest *info = loadingRequest.contentInformationRequest;
  if (info) {
    info.byteRangeAccessSupported = YES;
    info.contentLength = data.length;
    info.contentType = uti;
  }
  AVAssetResourceLoadingDataRequest *dataRequest = loadingRequest.dataRequest;
  if (dataRequest) {
    long long offset = dataRequest.requestedOffset;
    NSInteger length = dataRequest.requestedLength;
    if (dataRequest.requestsAllDataToEndOfResource) {
      length = (NSInteger)(data.length - offset);
    }
    if (offset >= 0 && offset < data.length && length > 0) {
      NSUInteger safeLength = (NSUInteger)MIN(length, data.length - offset);
      [dataRequest respondWithData:[data subdataWithRange:NSMakeRange((NSUInteger)offset, safeLength)]];
    }
  }
  [loadingRequest finishLoading];
}

- (NSDictionary *)fetch:(NSURL *)url headers:(NSDictionary *)headers {
  NSMutableURLRequest *request = [NSMutableURLRequest requestWithURL:url];
  request.timeoutInterval = 20;
  [request setValue:@"TurboVideo/1.0" forHTTPHeaderField:@"User-Agent"];
  [headers enumerateKeysAndObjectsUsingBlock:^(id key, id obj, BOOL *stop) {
    if ([key isKindOfClass:[NSString class]] && [obj isKindOfClass:[NSString class]]) {
      [request setValue:obj forHTTPHeaderField:key];
    }
  }];
  dispatch_semaphore_t gate = dispatch_semaphore_create(0);
  __block NSData *data = nil;
  __block NSError *error = nil;
  [[[NSURLSession sharedSession] dataTaskWithRequest:request
                                   completionHandler:^(NSData *received, NSURLResponse *response, NSError *taskError) {
    NSHTTPURLResponse *http = [response isKindOfClass:[NSHTTPURLResponse class]] ? (NSHTTPURLResponse *)response : nil;
    if (taskError) {
      error = taskError;
    } else if (http && http.statusCode >= 400) {
      error = [NSError errorWithDomain:@"TurboVideo" code:http.statusCode userInfo:@{NSLocalizedDescriptionKey: @"HTTP error"}];
    } else {
      data = received;
    }
    dispatch_semaphore_signal(gate);
  }] resume];
  dispatch_semaphore_wait(gate, dispatch_time(DISPATCH_TIME_NOW, 25 * NSEC_PER_SEC));
  return @{@"data": data ?: [NSData data], @"error": error ?: [NSNull null]};
}

- (NSString *)rewritePlaylist:(NSString *)body baseURL:(NSURL *)base {
  NSMutableArray *lines = [NSMutableArray array];
  for (NSString *raw in [body componentsSeparatedByString:@"\n"]) {
    NSString *line = [raw stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
    if (line.length == 0) {
      [lines addObject:raw];
      continue;
    }
    if ([line hasPrefix:@"#"]) {
      [lines addObject:[self rewriteTag:line base:base]];
    } else {
      NSURL *absolute = [NSURL URLWithString:line relativeToURL:base].absoluteURL;
      [lines addObject:absolute ? [self cacheURLForOriginal:absolute].absoluteString : line];
    }
  }
  return [lines componentsJoinedByString:@"\n"];
}

- (NSString *)rewriteTag:(NSString *)line base:(NSURL *)base {
  NSRegularExpression *regex = [NSRegularExpression regularExpressionWithPattern:@"URI=\"([^\"]+)\"" options:0 error:nil];
  NSMutableString *mutable = [line mutableCopy];
  NSArray<NSTextCheckingResult *> *matches = [regex matchesInString:line options:0 range:NSMakeRange(0, line.length)];
  for (NSTextCheckingResult *match in matches.reverseObjectEnumerator) {
    if (match.numberOfRanges < 2) {
      continue;
    }
    NSString *value = [line substringWithRange:[match rangeAtIndex:1]];
    NSURL *absolute = [NSURL URLWithString:value relativeToURL:base].absoluteURL;
    if (absolute == nil) {
      continue;
    }
    NSString *replacement = [NSString stringWithFormat:@"URI=\"%@\"", [self cacheURLForOriginal:absolute].absoluteString];
    [mutable replaceCharactersInRange:match.range withString:replacement];
  }
  return mutable;
}

- (NSURL *)cacheURLForOriginal:(NSURL *)original {
  NSString *ext = original.pathExtension.length ? original.pathExtension : @"bin";
  NSString *encoded = [self encode:original.absoluteString];
  NSString *url = [NSString stringWithFormat:@"turbocache://video/file/%@.%@", encoded, ext];
  return [NSURL URLWithString:url];
}

- (NSString *)encode:(NSString *)string {
  NSString *b64 = [[string dataUsingEncoding:NSUTF8StringEncoding] base64EncodedStringWithOptions:0];
  b64 = [[b64 stringByReplacingOccurrencesOfString:@"+" withString:@"-"] stringByReplacingOccurrencesOfString:@"/" withString:@"_"];
  return [b64 stringByTrimmingCharactersInSet:[NSCharacterSet characterSetWithCharactersInString:@"="]];
}

- (NSString *)decode:(NSString *)b64 {
  if (b64.length == 0) {
    return @"";
  }
  NSString *pad = [[b64 stringByReplacingOccurrencesOfString:@"-" withString:@"+"] stringByReplacingOccurrencesOfString:@"_" withString:@"/"];
  NSInteger rem = pad.length % 4;
  if (rem > 0) {
    pad = [pad stringByPaddingToLength:pad.length + (4 - rem) withString:@"=" startingAtIndex:0];
  }
  NSData *data = [[NSData alloc] initWithBase64EncodedString:pad options:0];
  return [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding] ?: @"";
}

- (NSString *)utiForURL:(NSURL *)url data:(NSData *)data {
  NSString *ext = url.pathExtension.lowercaseString;
  if ([ext isEqualToString:@"m3u8"]) return @"public.m3u-playlist";
  if ([ext isEqualToString:@"ts"]) return @"public.mpeg-2-transport-stream";
  if ([ext isEqualToString:@"aac"] || [ext isEqualToString:@"m4a"]) return @"public.aac-audio";
  if ([ext isEqualToString:@"vtt"]) return @"public.text";
  if ([ext isEqualToString:@"key"]) return @"public.data";
  return @"public.mpeg-4";
}

- (void)evictIfNeeded:(NSUInteger)incoming {
  NSArray<NSURL *> *files = [[NSFileManager defaultManager] contentsOfDirectoryAtURL:[self directory]
                                                           includingPropertiesForKeys:@[NSURLFileSizeKey, NSURLContentModificationDateKey]
                                                                              options:0
                                                                                error:nil];
  long long used = 0;
  for (NSURL *file in files) {
    NSNumber *size = nil;
    [file getResourceValue:&size forKey:NSURLFileSizeKey error:nil];
    used += size.longLongValue;
  }
  if (used + (long long)incoming < _limitBytes) {
    return;
  }
  NSArray *sorted = [files sortedArrayUsingComparator:^NSComparisonResult(NSURL *a, NSURL *b) {
    NSDate *da = nil;
    NSDate *db = nil;
    [a getResourceValue:&da forKey:NSURLContentModificationDateKey error:nil];
    [b getResourceValue:&db forKey:NSURLContentModificationDateKey error:nil];
    return [da compare:db];
  }];
  for (NSURL *file in sorted) {
    if (used + (long long)incoming < _limitBytes) {
      break;
    }
    NSNumber *size = nil;
    [file getResourceValue:&size forKey:NSURLFileSizeKey error:nil];
    if ([[NSFileManager defaultManager] removeItemAtURL:file error:nil]) {
      used -= size.longLongValue;
    }
  }
}

@end
