#import <Foundation/Foundation.h>
#import <AVFoundation/AVFoundation.h>

NS_ASSUME_NONNULL_BEGIN

@interface TurboVideoCache : NSObject <AVAssetResourceLoaderDelegate>

+ (instancetype)shared;
- (void)setLimitMb:(NSInteger)limitMb;
- (void)clear;
- (NSDictionary *)stats;
- (nullable NSURL *)completedFileForURL:(NSURL *)url;
- (void)downloadURL:(NSURL *)url headers:(nullable NSDictionary<NSString *, NSString *> *)headers;
- (AVURLAsset *)hlsAssetForURL:(NSURL *)url headers:(nullable NSDictionary<NSString *, NSString *> *)headers;

@end

NS_ASSUME_NONNULL_END
