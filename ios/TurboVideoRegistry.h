#import <Foundation/Foundation.h>

@class TurboVideoView;

NS_ASSUME_NONNULL_BEGIN

@interface TurboVideoRegistry : NSObject
+ (instancetype)shared;
- (void)registerView:(TurboVideoView *)view;
- (void)unregisterView:(TurboVideoView *)view;
- (nullable TurboVideoView *)viewForTag:(NSInteger)tag;
@end

NS_ASSUME_NONNULL_END
