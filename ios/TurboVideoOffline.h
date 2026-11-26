#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

@interface TurboVideoOffline : NSObject
+ (instancetype)shared;
- (NSDictionary *)enqueueURL:(NSURL *)url headers:(NSDictionary *)headers title:(NSString *)title;
- (NSArray *)downloads;
- (BOOL)removeDownload:(NSString *)downloadId;
- (NSString *)localUriForId:(NSString *)downloadId;
@end

NS_ASSUME_NONNULL_END
