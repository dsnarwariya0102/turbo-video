#import <React/RCTBridgeModule.h>

#ifdef RCT_NEW_ARCH_ENABLED
#import <RNTurboVideoSpec/RNTurboVideoSpec.h>
#endif

@interface TurboVideoModule : NSObject <RCTBridgeModule
#ifdef RCT_NEW_ARCH_ENABLED
, NativeTurboVideoModuleSpec
#endif
>
@end
