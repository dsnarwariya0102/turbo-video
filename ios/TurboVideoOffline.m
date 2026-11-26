#import "TurboVideoOffline.h"

@implementation TurboVideoOffline {
  NSMutableDictionary<NSString *, NSMutableDictionary *> *_items;
  dispatch_queue_t _queue;
}

+ (instancetype)shared {
  static TurboVideoOffline *offline;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    offline = [TurboVideoOffline new];
  });
  return offline;
}

- (instancetype)init {
  if (self = [super init]) {
    _queue = dispatch_queue_create("com.turbovideo.offline", DISPATCH_QUEUE_SERIAL);
    _items = [NSMutableDictionary dictionary];
    [self load];
  }
  return self;
}

- (NSURL *)directory {
  NSURL *docs = [[[NSFileManager defaultManager] URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask] firstObject];
  NSURL *dir = [docs URLByAppendingPathComponent:@"turbo-video-offline" isDirectory:YES];
  [[NSFileManager defaultManager] createDirectoryAtURL:dir withIntermediateDirectories:YES attributes:nil error:nil];
  return dir;
}

- (NSURL *)indexURL {
  return [[self directory] URLByAppendingPathComponent:@"index.json"];
}

- (void)load {
  NSData *data = [NSData dataWithContentsOfURL:[self indexURL]];
  if (!data) return;
  NSArray *array = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
  if (![array isKindOfClass:[NSArray class]]) return;
  for (NSDictionary *item in array) {
    NSString *itemId = item[@"id"];
    if ([itemId isKindOfClass:[NSString class]]) {
      _items[itemId] = [item mutableCopy];
    }
  }
}

- (void)persist {
  NSArray *values = _items.allValues;
  NSData *data = [NSJSONSerialization dataWithJSONObject:values options:0 error:nil];
  [data writeToURL:[self indexURL] atomically:YES];
}

- (NSString *)idForURI:(NSString *)uri {
  return [[NSUUID UUID] UUIDString]; // stable-ish via hash below
}

- (NSString *)stableId:(NSString *)uri {
  const char *c = uri.UTF8String;
  unsigned long hash = 5381;
  if (c) {
    int ch;
    while ((ch = *c++)) hash = ((hash << 5) + hash) + ch;
  }
  return [NSString stringWithFormat:@"%lx", hash];
}

- (NSDictionary *)enqueueURL:(NSURL *)url headers:(NSDictionary *)headers title:(NSString *)title {
  NSString *itemId = [self stableId:url.absoluteString];
  NSMutableDictionary *existing = _items[itemId];
  if ([existing[@"state"] isEqualToString:@"completed"]) {
    return existing;
  }
  NSMutableDictionary *item = [@{
    @"id": itemId,
    @"uri": url.absoluteString ?: @"",
    @"title": title.length ? title : @"Offline video",
    @"state": @"queued",
    @"bytesDownloaded": @0,
    @"bytesTotal": @0,
    @"localUri": @"",
    @"progress": @0
  } mutableCopy];
  _items[itemId] = item;
  [self persist];
  dispatch_async(_queue, ^{
    item[@"state"] = @"downloading";
    [self persist];
    NSMutableURLRequest *request = [NSMutableURLRequest requestWithURL:url];
    request.timeoutInterval = 30;
    [headers enumerateKeysAndObjectsUsingBlock:^(id key, id obj, BOOL *stop) {
      if ([key isKindOfClass:[NSString class]] && [obj isKindOfClass:[NSString class]]) {
        [request setValue:obj forHTTPHeaderField:key];
      }
    }];
    dispatch_semaphore_t gate = dispatch_semaphore_create(0);
    __block NSData *data = nil;
    __block NSError *error = nil;
    __block long long expected = 0;
    NSURLSession *session = [NSURLSession sharedSession];
    [[session dataTaskWithRequest:request completionHandler:^(NSData *received, NSURLResponse *response, NSError *taskError) {
      data = received;
      error = taskError;
      expected = response.expectedContentLength;
      dispatch_semaphore_signal(gate);
    }] resume];
    dispatch_semaphore_wait(gate, DISPATCH_TIME_FOREVER);
    if (error || data.length == 0) {
      item[@"state"] = @"failed";
      item[@"error"] = error.localizedDescription ?: @"Download failed";
      [self persist];
      return;
    }
    NSString *ext = url.pathExtension.length ? url.pathExtension : @"mp4";
    NSURL *file = [[self directory] URLByAppendingPathComponent:[NSString stringWithFormat:@"%@.%@", itemId, ext]];
    [data writeToURL:file atomically:YES];
    item[@"state"] = @"completed";
    item[@"bytesDownloaded"] = @(data.length);
    item[@"bytesTotal"] = @(expected > 0 ? expected : data.length);
    item[@"progress"] = @1;
    item[@"localUri"] = file.absoluteString;
    [self persist];
  });
  return item;
}

- (NSArray *)downloads {
  return _items.allValues;
}

- (BOOL)removeDownload:(NSString *)downloadId {
  NSMutableDictionary *item = _items[downloadId];
  if (!item) return NO;
  NSString *local = item[@"localUri"];
  if ([local isKindOfClass:[NSString class]] && local.length) {
    NSURL *url = [NSURL URLWithString:local];
    if (url) {
      [[NSFileManager defaultManager] removeItemAtURL:url error:nil];
    }
  }
  [_items removeObjectForKey:downloadId];
  [self persist];
  return YES;
}

- (NSString *)localUriForId:(NSString *)downloadId {
  return _items[downloadId][@"localUri"] ?: @"";
}

@end
