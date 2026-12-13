// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "RiffechoArticleBrowser",
    platforms: [.iOS(.v16)],
    products: [
        .library(
            name: "RiffechoArticleBrowser",
            targets: ["ArticleBrowserPlugin"])
    ],
    dependencies: [
        .package(name: "capacitor-ios", path: "../../ios/App/CapApp-SPM/symlinks/capacitor-ios")
    ],
    targets: [
        .target(
            name: "ArticleBrowserPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-ios")
            ],
            path: "ios/Sources/ArticleBrowserPlugin")
    ]
)
