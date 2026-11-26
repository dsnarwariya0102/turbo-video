#import "TurboVideoRegistry.h"
#import "TurboVideoView.h"

@implementation TurboVideoRegistry {
  NSMapTable<NSNumber *, TurboVideoView *> *_views;
}

+ (instancetype)shared {
  static TurboVideoRegistry *registry;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    registry = [TurboVideoRegistry new];
  });
  return registry;
}

- (instancetype)init {
  if (self = [super init]) {
    _views = [NSMapTable strongToWeakObjectsMapTable];
  }
  return self;
}

- (void)registerView:(TurboVideoView *)view {
  if (view.reactTag == nil) {
    return;
  }
  [_views setObject:view forKey:view.reactTag];
}

- (void)unregisterView:(TurboVideoView *)view {
  if (view.reactTag != nil) {
    [_views removeObjectForKey:view.reactTag];
  }
}

- (TurboVideoView *)viewForTag:(NSInteger)tag {
  return [_views objectForKey:@(tag)];
}

@end
