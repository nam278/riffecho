// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "RiffechoBackgroundAudio",
    platforms: [.iOS(.v16)],
    products: [
        .library(
            name: "RiffechoBackgroundAudio",
            targets: ["BackgroundAudioPlugin"])
    ],
    dependencies: [
        .package(name: "capacitor-ios", path: "../../../../../../../private/tmp/claude-501/s/492782380913/scratchpad/simcopy/mobile/ios/App/CapApp-SPM/symlinks/capacitor-ios")
    ],
    targets: [
        .target(
            name: "BackgroundAudioPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-ios")
            ],
            path: "ios/Sources/BackgroundAudioPlugin")
    ]
)
