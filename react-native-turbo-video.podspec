require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name         = "react-native-turbo-video"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = "https://github.com/YOUR_GITHUB_USERNAME/react-native-turbo-video"
  s.license      = package["license"]
  s.authors      = { "Dharmendra Singh" => "dev@local" }
  s.platforms    = { :ios => "13.4" }
  s.source       = { :git => "https://github.com/YOUR_GITHUB_USERNAME/react-native-turbo-video.git", :tag => "#{s.version}" }
  s.source_files = "ios/**/*.{h,m,mm}"
  s.frameworks   = "AVFoundation", "AVKit", "UIKit"

  if ENV["RCT_NEW_ARCH_ENABLED"] == "1" then
    s.compiler_flags = "-DRCT_NEW_ARCH_ENABLED=1"
    s.pod_target_xcconfig = {
      "HEADER_SEARCH_PATHS" => "\"$(PODS_ROOT)/boost\"",
      "OTHER_CPLUSPLUSFLAGS" => "-DRCT_NEW_ARCH_ENABLED=1",
      "CLANG_CXX_LANGUAGE_STANDARD" => "c++20",
      "DEFINES_MODULE" => "YES"
    }
    s.dependency "React-Core"
    s.dependency "React-Codegen"
    s.dependency "RCT-Folly"
    s.dependency "RCTRequired"
    s.dependency "RCTTypeSafety"
    s.dependency "ReactCommon/turbomodule/core"
  else
    s.dependency "React-Core"
  end
end
