import AppKit
import Foundation

private struct CommandResult {
    let exitCode: Int32
    let output: String

    var succeeded: Bool { exitCode == 0 }
}

// Only retain the public origins printed by lan:restart / lan:status, never the access link.
private final class ServerAddresses {
    let healthURL: URL
    let shareOrigins: [String]

    init?(_ result: CommandResult) {
        let lines = result.output.components(separatedBy: .newlines)
        guard result.succeeded, let line = lines.first(where: { $0.hasPrefix("Local: ") }),
              let local = URLComponents(string: String(line.dropFirst("Local: ".count))),
              let host = local.host, host == "localhost" || host == "127.0.0.1",
              let port = local.port, (1...65535).contains(port),
              local.string == "http://\(host):\(port)",
              let root = URL(string: "http://\(host):\(port)/") else { return nil }
        healthURL = root
        shareOrigins = lines.compactMap { line in
            guard host == "localhost", line.hasPrefix("LAN:") else { return nil }
            let origin = line.dropFirst("LAN:".count).trimmingCharacters(in: .whitespaces)
            guard let ip = URLComponents(string: origin)?.host,
                  origin == "http://\(ip):\(port)", !ip.hasPrefix("127.") else { return nil }
            let parts = ip.split(separator: ".", omittingEmptySubsequences: false)
            return parts.count == 4 && parts.allSatisfy({ UInt8($0) != nil }) ? origin : nil
        }
    }

    func accessURL(_ result: CommandResult, share: Bool = false) -> URL? {
        let text = result.output.trimmingCharacters(in: .whitespacesAndNewlines)
        let roots = share ? shareOrigins.map { $0 + "/" } : [healthURL.absoluteString]
        guard result.succeeded, !text.contains(where: \.isNewline),
              roots.contains(where: { text.hasPrefix($0 + "api/ai/access?") }) else { return nil }
        return URL(string: text)
    }
}

private struct ProjectManifest: Decodable {
    let name: String
    let repository: String

    var isXuanshu: Bool { name == "xuanshu" && repository == "github:lgch3136/xuanshu" }
}

private final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate {
    private var projectDirectory: String? {
        guard let file = Bundle.main.url(forResource: "project", withExtension: "txt"),
              let location = try? String(contentsOf: file, encoding: .utf8) else { return nil }
        let path = location.trimmingCharacters(in: .newlines)
        guard path.hasPrefix("/"),
              let data = try? Data(contentsOf: URL(fileURLWithPath: path + "/package.json")),
              let manifest = try? JSONDecoder().decode(ProjectManifest.self, from: data),
              manifest.isXuanshu,
              FileManager.default.fileExists(atPath: path + "/scripts/lan-server.mjs") else { return nil }
        return path
    }
    private let runtimePath = "/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin"
    private var addresses: ServerAddresses?
    private let serviceQueue = DispatchQueue(label: "com.xuanshu.local.service")

    private var window: NSWindow!
    private var statusDot: NSView!
    private var statusLabel: NSTextField!
    private var detailLabel: NSTextField!
    private var progressIndicator: NSProgressIndicator!
    private var openButton: NSButton!
    private var shareButton: NSButton!
    private var healthTimer: Timer?
    private var healthTask: URLSessionDataTask?
    private var consecutiveHealthFailures = 0
    private var restartInFlight = false
    private enum Shutdown { case idle, stopping, failed, approved }
    private var shutdown = Shutdown.idle

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)
        configureMenu()
        buildWindow()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        startManagedServer(openPageWhenReady: true)
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag {
            window.makeKeyAndOrderFront(nil)
        }
        NSApp.activate(ignoringOtherApps: true)
        openWebsiteAction()
        return true
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        NSApp.terminate(nil)
        return false
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        if shutdown == .approved {
            return .terminateNow
        }
        if shutdown == .stopping {
            return .terminateLater
        }

        shutdown = .stopping
        stopHealthMonitoring()
        setStatus(
            title: "正在关闭服务",
            detail: "正在等待本地服务退出…",
            color: NSColor(calibratedRed: 0.86, green: 0.66, blue: 0.33, alpha: 1),
            busy: true
        )
        openButton.isEnabled = false

        serviceQueue.async { [weak self, weak sender] in
            guard let self = self else { return }
            let result = self.runNpmScript("lan:stop")
            DispatchQueue.main.async {
                self.shutdown = result.succeeded ? .approved : .failed
                if !result.succeeded {
                    self.setStatus(
                        title: "停止失败",
                        detail: "服务可能仍在运行。可重试“停止并退出”，或仅退出应用。",
                        color: .systemRed,
                        busy: false
                    )
                    self.openButton.title = "仅退出应用"
                    self.openButton.keyEquivalent = ""
                    self.openButton.action = #selector(self.quitWithoutStopping)
                    self.openButton.isEnabled = true
                    self.window.makeKeyAndOrderFront(nil)
                }
                sender?.reply(toApplicationShouldTerminate: result.succeeded)
            }
        }
        return .terminateLater
    }

    @objc private func quitWithoutStopping() {
        guard shutdown == .failed else { return }
        shutdown = .approved
        NSApp.terminate(nil)
    }

    private func configureMenu() {
        let mainMenu = NSMenu()
        let appMenuItem = NSMenuItem()
        let appMenu = NSMenu()
        let openItem = NSMenuItem(
            title: "打开玄枢",
            action: #selector(openWebsiteAction),
            keyEquivalent: "o"
        )
        openItem.target = self
        appMenu.addItem(openItem)
        appMenu.addItem(.separator())
        appMenu.addItem(
            withTitle: "退出玄枢本地版",
            action: #selector(NSApplication.terminate(_:)),
            keyEquivalent: "q"
        )
        appMenuItem.submenu = appMenu
        mainMenu.addItem(appMenuItem)
        NSApp.mainMenu = mainMenu
    }

    private func buildWindow() {
        let frame = NSRect(x: 0, y: 0, width: 520, height: 330)
        window = NSWindow(
            contentRect: frame,
            styleMask: [.titled, .closable, .miniaturizable],
            backing: .buffered,
            defer: false
        )
        window.title = "玄枢本地版"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.isMovableByWindowBackground = true
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.center()

        let visualEffect = NSVisualEffectView(frame: frame)
        visualEffect.material = .underWindowBackground
        visualEffect.blendingMode = .behindWindow
        visualEffect.state = .active
        window.contentView = visualEffect

        let content = NSView()
        content.translatesAutoresizingMaskIntoConstraints = false
        visualEffect.addSubview(content)

        let iconView = NSImageView()
        iconView.image = NSApp.applicationIconImage
        iconView.imageScaling = .scaleProportionallyUpOrDown
        iconView.translatesAutoresizingMaskIntoConstraints = false

        let titleLabel = label(
            "玄枢本地版",
            font: .systemFont(ofSize: 28, weight: .semibold),
            color: NSColor(calibratedRed: 0.77, green: 0.91, blue: 0.92, alpha: 1)
        )
        let subtitleLabel = label(
            "应用启动时开启本地服务，退出前尝试停止服务。",
            font: .systemFont(ofSize: 14, weight: .regular),
            color: .secondaryLabelColor
        )

        statusDot = NSView()
        statusDot.wantsLayer = true
        statusDot.layer?.cornerRadius = 5
        statusDot.translatesAutoresizingMaskIntoConstraints = false

        statusLabel = label(
            "准备启动",
            font: .systemFont(ofSize: 16, weight: .medium),
            color: .labelColor
        )
        detailLabel = label(
            "正在检查本地运行环境…",
            font: .systemFont(ofSize: 13, weight: .regular),
            color: .secondaryLabelColor
        )
        detailLabel.maximumNumberOfLines = 2
        detailLabel.lineBreakMode = .byWordWrapping

        progressIndicator = NSProgressIndicator()
        progressIndicator.style = .spinning
        progressIndicator.controlSize = .small
        progressIndicator.translatesAutoresizingMaskIntoConstraints = false

        let statusRow = NSStackView(views: [statusDot, statusLabel, progressIndicator])
        statusRow.orientation = .horizontal
        statusRow.alignment = .centerY
        statusRow.spacing = 10
        statusRow.translatesAutoresizingMaskIntoConstraints = false

        openButton = NSButton(title: "打开玄枢", target: self, action: #selector(openWebsiteAction))
        openButton.bezelStyle = .rounded
        openButton.controlSize = .regular
        openButton.keyEquivalent = "\r"
        openButton.isEnabled = false

        shareButton = NSButton(title: "复制手机地址", target: self, action: #selector(copyShareURL))
        shareButton.bezelStyle = .rounded
        shareButton.controlSize = .regular
        shareButton.isEnabled = false
        shareButton.isHidden = true

        let quitButton = NSButton(title: "停止并退出", target: NSApp, action: #selector(NSApplication.terminate(_:)))
        quitButton.bezelStyle = .rounded
        quitButton.controlSize = .regular

        let buttonRow = NSStackView(views: [openButton, shareButton, quitButton])
        buttonRow.orientation = .horizontal
        buttonRow.alignment = .centerY
        buttonRow.distribution = .fillEqually
        buttonRow.spacing = 10
        buttonRow.translatesAutoresizingMaskIntoConstraints = false

        let divider = NSBox()
        divider.boxType = .separator
        divider.translatesAutoresizingMaskIntoConstraints = false

        content.addSubview(iconView)
        content.addSubview(titleLabel)
        content.addSubview(subtitleLabel)
        content.addSubview(statusRow)
        content.addSubview(detailLabel)
        content.addSubview(divider)
        content.addSubview(buttonRow)

        NSLayoutConstraint.activate([
            content.leadingAnchor.constraint(equalTo: visualEffect.leadingAnchor, constant: 30),
            content.trailingAnchor.constraint(equalTo: visualEffect.trailingAnchor, constant: -30),
            content.topAnchor.constraint(equalTo: visualEffect.topAnchor, constant: 34),
            content.bottomAnchor.constraint(equalTo: visualEffect.bottomAnchor, constant: -28),

            iconView.leadingAnchor.constraint(equalTo: content.leadingAnchor),
            iconView.topAnchor.constraint(equalTo: content.topAnchor),
            iconView.widthAnchor.constraint(equalToConstant: 64),
            iconView.heightAnchor.constraint(equalToConstant: 64),

            titleLabel.leadingAnchor.constraint(equalTo: iconView.trailingAnchor, constant: 16),
            titleLabel.topAnchor.constraint(equalTo: iconView.topAnchor, constant: 4),
            titleLabel.trailingAnchor.constraint(lessThanOrEqualTo: content.trailingAnchor),

            subtitleLabel.leadingAnchor.constraint(equalTo: titleLabel.leadingAnchor),
            subtitleLabel.topAnchor.constraint(equalTo: titleLabel.bottomAnchor, constant: 7),
            subtitleLabel.trailingAnchor.constraint(lessThanOrEqualTo: content.trailingAnchor),

            statusRow.leadingAnchor.constraint(equalTo: content.leadingAnchor),
            statusRow.topAnchor.constraint(equalTo: iconView.bottomAnchor, constant: 34),
            statusRow.trailingAnchor.constraint(lessThanOrEqualTo: content.trailingAnchor),

            statusDot.widthAnchor.constraint(equalToConstant: 10),
            statusDot.heightAnchor.constraint(equalToConstant: 10),
            progressIndicator.widthAnchor.constraint(equalToConstant: 16),
            progressIndicator.heightAnchor.constraint(equalToConstant: 16),

            detailLabel.leadingAnchor.constraint(equalTo: content.leadingAnchor),
            detailLabel.topAnchor.constraint(equalTo: statusRow.bottomAnchor, constant: 10),
            detailLabel.trailingAnchor.constraint(equalTo: content.trailingAnchor),

            divider.leadingAnchor.constraint(equalTo: content.leadingAnchor),
            divider.trailingAnchor.constraint(equalTo: content.trailingAnchor),
            divider.topAnchor.constraint(equalTo: detailLabel.bottomAnchor, constant: 25),

            buttonRow.leadingAnchor.constraint(equalTo: content.leadingAnchor),
            buttonRow.trailingAnchor.constraint(equalTo: content.trailingAnchor),
            buttonRow.topAnchor.constraint(equalTo: divider.bottomAnchor, constant: 22),
            buttonRow.heightAnchor.constraint(equalToConstant: 38),
            buttonRow.bottomAnchor.constraint(lessThanOrEqualTo: content.bottomAnchor),
        ])

        setStatus(
            title: "准备启动",
            detail: "正在检查本地运行环境…",
            color: NSColor(calibratedRed: 0.86, green: 0.66, blue: 0.33, alpha: 1),
            busy: true
        )
    }

    private func label(_ text: String, font: NSFont, color: NSColor) -> NSTextField {
        let field = NSTextField(labelWithString: text)
        field.font = font
        field.textColor = color
        field.translatesAutoresizingMaskIntoConstraints = false
        return field
    }

    private func setStatus(title: String, detail: String, color: NSColor, busy: Bool) {
        statusLabel.stringValue = title
        detailLabel.stringValue = detail
        statusDot.layer?.backgroundColor = color.cgColor
        if busy {
            progressIndicator.startAnimation(nil)
            progressIndicator.isHidden = false
        } else {
            progressIndicator.stopAnimation(nil)
            progressIndicator.isHidden = true
        }
    }

    private func startManagedServer(openPageWhenReady: Bool, recovery: Bool = false) {
        guard shutdown == .idle, !restartInFlight else { return }
        let refresh = addresses != nil && !recovery
        stopHealthMonitoring()
        restartInFlight = true
        openButton.isEnabled = false
        setStatus(
            title: recovery ? "正在恢复服务" : (refresh ? "正在确认服务状态" : "正在启动服务"),
            detail: recovery ? "健康检查连续失败，正在自动重启…" : "正在获取本机地址，请稍候。",
            color: NSColor(calibratedRed: 0.86, green: 0.66, blue: 0.33, alpha: 1),
            busy: true
        )

        serviceQueue.async { [weak self] in
            guard let self = self else { return }
            var result = self.runNpmScript(refresh ? "lan:status" : "lan:restart")
            if refresh, result.succeeded, result.output.hasPrefix("LAN server is not running.") {
                result = self.runNpmScript("lan:start")
            }
            let server = ServerAddresses(result)
            let url = server?.accessURL(self.runNpmScript("lan:url"))

            DispatchQueue.main.async { [result] in
                self.restartInFlight = false
                guard self.shutdown == .idle else { return }
                self.openButton.isEnabled = true
                if let server = server, let url = url {
                    self.addresses = server
                    self.consecutiveHealthFailures = 0
                    self.shareButton.isHidden = server.shareOrigins.isEmpty
                    self.shareButton.isEnabled = !server.shareOrigins.isEmpty
                    self.showOnlineStatus()
                    self.startHealthMonitoring()
                    if openPageWhenReady {
                        NSWorkspace.shared.open(url)
                    }
                    return
                }

                self.setStatus(
                    title: "无法确认本地服务",
                    detail: result.succeeded ? "未取得有效的本机地址，请重试。" : self.conciseError(result.output),
                    color: NSColor(calibratedRed: 0.88, green: 0.38, blue: 0.45, alpha: 1),
                    busy: false
                )
            }
        }
    }

    private func showOnlineStatus() {
        setStatus(
            title: "服务已在线",
            detail: shareButton.isHidden ? "可在本机访问，当前没有可分享的局域网地址。" : "可在本机访问，也可为同一局域网的设备复制授权地址。",
            color: NSColor(calibratedRed: 0.35, green: 0.76, blue: 0.66, alpha: 1),
            busy: false
        )
    }

    private func stopHealthMonitoring() {
        addresses = nil
        healthTimer?.invalidate()
        healthTimer = nil
        healthTask?.cancel()
        healthTask = nil
        shareButton.isEnabled = false
        shareButton.isHidden = true
    }

    private func startHealthMonitoring() {
        healthTimer = Timer.scheduledTimer(withTimeInterval: 8, repeats: true) { [weak self] _ in
            self?.checkHealth()
        }
        healthTimer?.tolerance = 1
        RunLoop.main.add(healthTimer!, forMode: .common)
    }

    private func checkHealth() {
        guard let server = addresses, healthTask == nil else { return }
        var request = URLRequest(url: server.healthURL, cachePolicy: .reloadIgnoringLocalCacheData)
        request.httpShouldHandleCookies = false
        request.httpMethod = "HEAD"
        request.timeoutInterval = 5
        healthTask = URLSession.shared.dataTask(with: request) { [weak self] _, response, error in
            DispatchQueue.main.async {
                guard let self = self, self.addresses === server else { return }
                self.healthTask = nil

                let statusCode = (response as? HTTPURLResponse)?.statusCode ?? 0
                if error == nil, (200..<500).contains(statusCode) {
                    if self.consecutiveHealthFailures > 0 { self.showOnlineStatus() }
                    self.consecutiveHealthFailures = 0
                    return
                }

                self.consecutiveHealthFailures += 1
                if self.consecutiveHealthFailures >= 2 {
                    self.startManagedServer(openPageWhenReady: false, recovery: true)
                } else {
                    self.setStatus(
                        title: "正在确认服务状态",
                        detail: "本地页面暂未响应，将再次检查。",
                        color: NSColor(calibratedRed: 0.86, green: 0.66, blue: 0.33, alpha: 1),
                        busy: true
                    )
                }
            }
        }
        healthTask?.resume()
    }

    @objc private func openWebsiteAction() {
        startManagedServer(openPageWhenReady: true)
    }

    @objc private func copyShareURL() {
        guard let server = addresses, !server.shareOrigins.isEmpty, shareButton.isEnabled else { return }
        shareButton.isEnabled = false
        serviceQueue.async { [weak self] in
            guard let self = self else { return }
            let result = self.runNpmScript("lan:share")
            DispatchQueue.main.async {
                guard self.addresses === server else { return }
                guard let url = server.accessURL(result, share: true) else {
                    self.shareButton.isHidden = true
                    self.setStatus(
                        title: "地址生成失败",
                        detail: "未取得当前局域网地址，请点击“打开玄枢”重新检查。",
                        color: NSColor(calibratedRed: 0.88, green: 0.38, blue: 0.45, alpha: 1),
                        busy: false
                    )
                    return
                }
                self.shareButton.isEnabled = true
                NSPasteboard.general.clearContents()
                guard NSPasteboard.general.setString(url.absoluteString, forType: .string) else {
                    self.setStatus(title: "复制失败", detail: "无法写入剪贴板，请重试。", color: .systemRed, busy: false)
                    return
                }
                self.setStatus(
                    title: "手机地址已复制",
                    detail: "地址包含本地授权，仅限可信设备使用。",
                    color: NSColor(calibratedRed: 0.35, green: 0.76, blue: 0.66, alpha: 1),
                    busy: false
                )
            }
        }
    }

    private func runNpmScript(_ script: String) -> CommandResult {
        guard let projectDirectory = projectDirectory else {
            return CommandResult(exitCode: 1, output: "找不到玄枢项目。请在项目目录重新运行 npm run mac:app。")
        }
        let npmCandidates = ["/usr/local/bin/npm", "/opt/homebrew/bin/npm"]
        guard let npmPath = npmCandidates.first(where: { FileManager.default.isExecutableFile(atPath: $0) }) else {
            return CommandResult(exitCode: 127, output: "没有找到 npm，请先安装 Node.js。")
        }

        let process = Process()
        let pipe = Pipe()
        process.executableURL = URL(fileURLWithPath: npmPath)
        process.arguments = ["run", "--silent", script]
        process.currentDirectoryURL = URL(fileURLWithPath: projectDirectory, isDirectory: true)
        process.standardOutput = pipe
        // Only stdout is part of the single-line access URL contract.
        if script == "lan:url" || script == "lan:share" {
            process.standardError = FileHandle.nullDevice
        } else {
            process.standardError = pipe
        }
        var environment = ProcessInfo.processInfo.environment
        environment["PATH"] = runtimePath
        process.environment = environment

        do {
            try process.run()
            let data = pipe.fileHandleForReading.readDataToEndOfFile()
            process.waitUntilExit()
            let output = String(data: data, encoding: .utf8) ?? ""
            return CommandResult(exitCode: process.terminationStatus, output: output)
        } catch {
            return CommandResult(exitCode: 126, output: error.localizedDescription)
        }
    }

    private func conciseError(_ output: String) -> String {
        if output.contains("is already in use by another process") || output.contains("is responding, but") {
            return "服务端口正被其他程序占用，请检查端口设置。"
        }
        if output.hasPrefix("没有找到 npm") { return "没有找到 npm，请先安装 Node.js。" }
        if output.hasPrefix("找不到玄枢项目") { return "无法确认玄枢项目，请检查项目目录和项目清单。" }
        return "请检查玄枢项目目录、运行环境和服务状态后重试。"
    }
}

let application = NSApplication.shared
private let delegate = AppDelegate()
application.delegate = delegate
application.run()
