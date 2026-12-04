// The phone's own update of its web app (D833, T4500–T4513), the native side: the public key, the signed manifest, the zip read by strict
// rules, the folders of the downloaded web apps and the choice of one at every launch (`RdWebState`). CI makes the packages by the same
// rules (`scripts/phone-web-lib.mjs`) and checks each one with them before it is published. The web app (`src/mobile/webUpdate.ts`) only
// asks: it never hands a file, a path or a key to this side. Foundation and CryptoKit only – tests/ios/RdWebTests builds it on CI's Mac.
import Foundation
import CryptoKit

/// The public key the web apps are signed with (Ed25519, its raw 32 bytes in base64). Its private half lives only in the repository's
/// secret `RD_PHONE_WEB_SIGNING_KEY` (`scripts/phone-web-keys.mjs --write` sets this value). The placeholder turns the update off.
enum RdWebKey {
    static let placeholder = "PLACEHOLDER"
    static let publicKey = "YjlvbdIbrGEOhlb5DWpYI9z920fQZvvRZnNhdLLpEPQ="
}

/// The newest manifest at its fixed address (the release `altstore`, beside the AltStore source) and where packages may come from.
enum RdWebSource {
    static let manifest = "https://github.com/Clatir/RegulatedDay/releases/download/altstore/phone-web.json"
    static let packages = "https://github.com/Clatir/RegulatedDay/releases/download/"
}

enum RdWebLimits {
    static let manifestBytes = 64 * 1024
    static let zipBytes = 64 * 1024 * 1024
    static let unpackedBytes = 256 * 1024 * 1024
    static let entries = 10_000
    static let nameBytes = 512
}

/// Why a step stopped: `reason` – a word the web app says in Polish (`network`, `signature`, `format`, `package`, `storage`, `off`).
struct RdWebFailure: Error, Equatable {
    let reason: String
    let detail: String
}

/// A manifest of a version (`phone-web.json`): every field the phone acts on is signed.
struct RdWebManifest: Equatable {
    let version: String
    let minNative: String
    let url: String
    let size: Int
    let sha256: String
    let signature: Data

    static func parse(_ data: Data) throws -> RdWebManifest {
        let wrong = RdWebFailure(reason: "format", detail: "manifest")
        guard data.count <= RdWebLimits.manifestBytes,
              let o = (try? JSONSerialization.jsonObject(with: data, options: [])) as? [String: Any] else { throw wrong }
        guard (o["format"] as? Int) == 1,
              let version = o["version"] as? String, RdVersion.parts(version) != nil,
              let minNative = o["minNative"] as? String, RdVersion.parts(minNative) != nil,
              let url = o["url"] as? String,
              let size = o["size"] as? Int, size > 0, size <= RdWebLimits.zipBytes,
              let sum = o["sha256"] as? String, sum.utf8.count == 64, sum.allSatisfy({ "0123456789abcdef".contains($0) }),
              let signatureText = o["signature"] as? String,
              let signature = Data(base64Encoded: signatureText), signature.count == 64 else { throw wrong }
        return RdWebManifest(version: version, minNative: minNative, url: url, size: size, sha256: sum, signature: signature)
    }

    /// The text signed: the purpose, then the fields, one per line (`signedMessage` of the scripts – byte for byte).
    var signedMessage: Data {
        return Data("RD-PHONE-WEB 1\nversion=\(version)\nminNative=\(minNative)\nurl=\(url)\nsize=\(size)\nsha256=\(sha256)\n".utf8)
    }

    func signed(by publicKey: String) -> Bool {
        guard let raw = Data(base64Encoded: publicKey), raw.count == 32,
              let key = try? Curve25519.Signing.PublicKey(rawRepresentation: raw) else { return false }
        return key.isValidSignature(signature, for: signedMessage)
    }
}

enum RdWebHash {
    static func sha256(_ data: Data) -> String {
        return SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    }
}

enum RdCrc32 {
    private static let table: [UInt32] = (0..<256).map { i -> UInt32 in
        var c = UInt32(i)
        for _ in 0..<8 { c = (c & 1) != 0 ? 0xEDB8_8320 ^ (c >> 1) : c >> 1 }
        return c
    }

    static func of(_ data: Data) -> UInt32 {
        var c: UInt32 = 0xFFFF_FFFF
        for byte in data { c = table[Int((c ^ UInt32(byte)) & 0xFF)] ^ (c >> 8) }
        return c ^ 0xFFFF_FFFF
    }
}

enum RdWebPath {
    /// Why a name of a zip entry is not a safe relative path of a file (nil – safe) – `unsafeName` of the scripts: nothing outside the folder.
    static func unsafe(_ name: String) -> String? {
        if name.isEmpty { return "empty" }
        if name.utf8.count > RdWebLimits.nameBytes { return "too long" }
        if name.hasPrefix("/") { return "absolute" }
        if name.hasSuffix("/") { return "folder entry" }
        for u in name.unicodeScalars where u.value < 0x20 || u.value == 0x7F || u == "\\" || u == ":" {
            return "forbidden character"
        }
        for part in name.split(separator: "/", omittingEmptySubsequences: false) {
            if part.isEmpty { return "empty part" }
            if part == "." || part == ".." { return "dot part" }
        }
        return nil
    }
}

struct RdZipFile: Equatable {
    let name: String
    let data: Data
}

/// The zip of a package, read by the rules of `readZip` in the scripts (the same checks, the same order).
enum RdZip {
    static func files(_ zip: Data) throws -> [RdZipFile] {
        let b = [UInt8](zip)
        func bad(_ why: String) -> RdWebFailure { return RdWebFailure(reason: "package", detail: "zip: \(why)") }
        func r16(_ i: Int) throws -> Int {
            guard i >= 0, i + 2 <= b.count else { throw bad("short") }
            return Int(b[i]) | Int(b[i + 1]) << 8
        }
        func r32(_ i: Int) throws -> Int {
            guard i >= 0, i + 4 <= b.count else { throw bad("short") }
            return Int(b[i]) | Int(b[i + 1]) << 8 | Int(b[i + 2]) << 16 | Int(b[i + 3]) << 24
        }
        guard b.count <= RdWebLimits.zipBytes else { throw bad("too large") }
        let eocd = b.count - 22
        guard eocd >= 0, try r32(eocd) == 0x0605_4B50 else { throw bad("no end record") }
        guard try r16(eocd + 4) == 0, try r16(eocd + 6) == 0 else { throw bad("more disks") }
        let count = try r16(eocd + 8)
        guard try r16(eocd + 10) == count else { throw bad("entry counts differ") }
        let cdSize = try r32(eocd + 12)
        let cdStart = try r32(eocd + 16)
        guard try r16(eocd + 20) == 0 else { throw bad("comment") }
        guard cdStart + cdSize == eocd else { throw bad("directory not before the end record") }
        guard count <= RdWebLimits.entries else { throw bad("too many entries") }
        var out: [RdZipFile] = []
        var seen = Set<String>()
        var p = cdStart
        var dataEnd = 0
        var total = 0
        for _ in 0..<count {
            guard try r32(p) == 0x0201_4B50 else { throw bad("directory entry") }
            let flags = try r16(p + 8)
            guard flags & ~0x0800 == 0 else { throw bad("flags (encryption or data descriptor)") }
            let method = try r16(p + 10)
            guard method == 0 || method == 8 else { throw bad("method") }
            let crc = try r32(p + 16)
            let csize = try r32(p + 20)
            let size = try r32(p + 24)
            let nlen = try r16(p + 28)
            let elen = try r16(p + 30)
            let clen = try r16(p + 32)
            guard try r16(p + 34) == 0 else { throw bad("disk") }
            let local = try r32(p + 42)
            guard csize != 0xFFFF_FFFF, size != 0xFFFF_FFFF, local != 0xFFFF_FFFF else { throw bad("zip64") }
            guard p + 46 + nlen + elen + clen <= eocd else { throw bad("directory entry past the directory") }
            let nameBytes = Array(b[(p + 46)..<(p + 46 + nlen)])
            guard let name = String(bytes: nameBytes, encoding: .utf8) else { throw bad("name not UTF-8") }
            if let why = RdWebPath.unsafe(name) { throw bad("unsafe name \(name) (\(why))") }
            let key = name.lowercased()
            guard !seen.contains(key) else { throw bad("repeated name \(name)") }
            seen.insert(key)
            guard local >= dataEnd, try r32(local) == 0x0403_4B50 else { throw bad("local header") }
            guard try r16(local + 6) == flags, try r16(local + 8) == method else { throw bad("local header differs") }
            guard try r32(local + 14) == crc, try r32(local + 18) == csize, try r32(local + 22) == size else { throw bad("local sizes differ") }
            let lnlen = try r16(local + 26)
            let lelen = try r16(local + 28)
            let start = local + 30 + lnlen + lelen
            guard lnlen == nlen, start + csize <= cdStart else { throw bad("data past the directory") }
            guard Array(b[(local + 30)..<(local + 30 + lnlen)]) == nameBytes else { throw bad("local name differs") }
            dataEnd = start + csize
            total += size
            guard total <= RdWebLimits.unpackedBytes else { throw bad("unpacked too large") }
            let raw = Data(b[start..<(start + csize)])
            let data: Data
            if method == 0 {
                guard csize == size else { throw bad("stored sizes differ") }
                data = raw
            } else {
                guard size > 0 else { throw bad("empty deflated entry") }
                // `.zlib` of Foundation is raw DEFLATE (RFC 1951) – what the scripts write (`deflateRawSync`).
                guard let inflated = try? (raw as NSData).decompressed(using: .zlib) as Data else { throw bad("deflate") }
                data = inflated
            }
            guard data.count == size, Int(RdCrc32.of(data)) == crc else { throw bad("content of \(name)") }
            out.append(RdZipFile(name: name, data: data))
            p += 46 + nlen + elen + clen
        }
        guard p == eocd else { throw bad("directory size") }
        for f in out {
            let parts = f.name.lowercased().split(separator: "/")
            var prefix = ""
            for part in parts.dropLast() {
                prefix = prefix.isEmpty ? String(part) : prefix + "/" + String(part)
                guard !seen.contains(prefix) else { throw bad("file where a folder is: \(prefix)") }
            }
        }
        return out
    }

    /// The version a web app says of itself (`rd-web.json` of the build).
    static func version(of data: Data?) -> String? {
        guard let data = data,
              let o = (try? JSONSerialization.jsonObject(with: data, options: [])) as? [String: Any] else { return nil }
        return o["version"] as? String
    }
}

/// The folders of the downloaded web apps and the state (`Library/NoCloud/rd-web` – not in iCloud's backup, downloaded again when needed).
final class RdWebStore {
    let root: URL

    init(root: URL) {
        self.root = root
    }

    static func standard() -> RdWebStore {
        let library = FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask)[0]
        return RdWebStore(root: library.appendingPathComponent("NoCloud", isDirectory: true).appendingPathComponent("rd-web", isDirectory: true))
    }

    var bundles: URL { return root.appendingPathComponent("bundles", isDirectory: true) }
    var stateFile: URL { return root.appendingPathComponent("state.json") }

    func dir(_ version: String) -> URL {
        return bundles.appendingPathComponent(version, isDirectory: true)
    }

    /// The folder of the version is whole (its `index.html` is there).
    func has(_ version: String) -> Bool {
        guard RdVersion.parts(version) != nil else { return false }
        return FileManager.default.fileExists(atPath: dir(version).appendingPathComponent("index.html").path)
    }

    /// The state kept; none or unreadable – the first one (the built-in web app, the switch on).
    func load() -> RdWebState {
        guard let data = try? Data(contentsOf: stateFile), let s = try? JSONDecoder().decode(RdWebState.self, from: data) else { return RdWebState() }
        return s
    }

    func save(_ s: RdWebState) throws {
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true, attributes: nil)
        try JSONEncoder().encode(s).write(to: stateFile, options: .atomic)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        var r = root
        try? r.setResourceValues(values)
    }

    /// Every folder of `bundles/` but the kept ones goes (also what an unpacking cut short left).
    func sweep(keep: Set<String>) {
        guard let names = try? FileManager.default.contentsOfDirectory(atPath: bundles.path) else { return }
        for name in names where !keep.contains(name) {
            try? FileManager.default.removeItem(at: bundles.appendingPathComponent(name))
        }
    }

    /// A checked package as the folder of `version`: written into a staging folder, then moved – never half a web app in its place.
    func write(_ files: [RdZipFile], version: String) throws {
        let fm = FileManager.default
        let staging = bundles.appendingPathComponent(".staging-\(UUID().uuidString)", isDirectory: true)
        do {
            try fm.createDirectory(at: staging, withIntermediateDirectories: true, attributes: nil)
            let base = staging.standardizedFileURL.path + "/"
            for f in files {
                guard RdWebPath.unsafe(f.name) == nil else { throw RdWebFailure(reason: "package", detail: "unsafe name") }
                let dest = staging.appendingPathComponent(f.name).standardizedFileURL
                guard dest.path.hasPrefix(base) else { throw RdWebFailure(reason: "package", detail: "outside the folder") }
                try fm.createDirectory(at: dest.deletingLastPathComponent(), withIntermediateDirectories: true, attributes: nil)
                try f.data.write(to: dest, options: .atomic)
            }
            let target = dir(version)
            if fm.fileExists(atPath: target.path) { try fm.removeItem(at: target) }
            try fm.moveItem(at: staging, to: target)
        } catch {
            try? fm.removeItem(at: staging)
            if let failure = error as? RdWebFailure { throw failure }
            throw RdWebFailure(reason: "storage", detail: "\(error)")
        }
    }
}

enum RdWebInstall: Equatable {
    case installed(String)
    case refused(String)
    case failed(RdWebFailure)
}

/// The update at run time: the web app of this launch, the boot signals, the check and the download (state changes on one queue).
final class RdWeb {
    static let shared = RdWeb(store: RdWebStore.standard(), bundle: Bundle.main, environment: ProcessInfo.processInfo.environment)

    let store: RdWebStore
    /// The native part's version and the built-in web app's (its `rd-web.json`; the native one when it has none).
    let native: String
    let builtin: String
    let builtinDir: URL?
    let publicKey: String
    let manifestURL: String
    let packagesPrefix: String
    /// The simulator's test source of CI (Debug builds only): every check is due.
    let test: Bool
    /// The first screen of a trial must come in this time, else the page goes back to the last good web app.
    let watchdogSeconds: Double
    /// Loads another web app into the page (the bridge's `setServerBasePath`) – set by the view controller.
    var reload: ((URL) -> Void)?

    private let queue = DispatchQueue(label: "app.regulatedday.web")
    private var state: RdWebState
    private var running: RdWebBundle?
    private var mounted = false
    private var installing = false
    private var checked: RdWebManifest?

    init(store: RdWebStore, bundle: Bundle, environment: [String: String]) {
        self.store = store
        let nativeVersion = bundle.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""
        let dir = bundle.url(forResource: "public", withExtension: nil)
        native = nativeVersion
        builtinDir = dir
        builtin = RdZip.version(of: dir.flatMap { try? Data(contentsOf: $0.appendingPathComponent("rd-web.json")) }) ?? nativeVersion
        var key = RdWebKey.publicKey
        var source = RdWebSource.manifest
        var prefix = RdWebSource.packages
        var test = false
        var watchdog = 20.0
        #if DEBUG
        // CI's simulator check (tests/ios/web-update-e2e.sh) brings its own key and source; without them a Debug build never updates.
        key = RdWebKey.placeholder
        if let testKey = environment["RD_WEB_TEST_KEY"], let testSource = environment["RD_WEB_TEST_SOURCE"], let url = URL(string: testSource) {
            key = testKey
            source = testSource
            prefix = url.deletingLastPathComponent().absoluteString
            test = true
            if let seconds = environment["RD_WEB_TEST_WATCHDOG"].flatMap({ Double($0) }) { watchdog = seconds }
        }
        #endif
        publicKey = key
        manifestURL = source
        packagesPrefix = prefix
        self.test = test
        watchdogSeconds = watchdog
        state = store.load()
    }

    /// The update can run: a real key, versions it can compare.
    var enabled: Bool {
        return publicKey != RdWebKey.placeholder && RdVersion.parts(native) != nil && RdVersion.parts(builtin) != nil
    }

    private func keptNow() -> Set<String> {
        var keep = state.kept
        if let r = running { keep.insert(r.version) }
        return keep
    }

    /// The folder this launch loads (nil – the built-in one); the state moved on (a trial launched, one given up) is kept first.
    func launchDirectory() -> URL? {
        return queue.sync { () -> URL? in
            guard enabled else {
                running = nil
                return nil
            }
            let plan = state.launch(builtin: builtin, native: native, has: { self.store.has($0) })
            var use = plan.use
            state = plan.state
            do {
                try store.save(state)
            } catch {
                // A trial whose launch could not be noted would be tried again and again: the last good one instead.
                if use != nil && use == state.trial {
                    state.trialLaunched = false
                    use = state.fallback(native: native)
                }
            }
            running = use
            mounted = false
            store.sweep(keep: keptNow())
            if let failed = state.failed { print("RD_WEB_GAVE_UP \(failed)") }
            print("RD_WEB_LAUNCH \(use?.version ?? "builtin")")
            return use.map { store.dir($0.version) }
        }
    }

    /// A trial loaded: its first screen must come in time (`mounted`), else the page goes back to the last good web app now.
    func watchTrial() {
        let trial: RdWebBundle? = queue.sync { () -> RdWebBundle? in
            guard let r = running, state.trial == r else { return nil }
            return r
        }
        guard let t = trial else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + watchdogSeconds) { [weak self] in
            guard let self = self else { return }
            let late = self.queue.sync { () -> Bool in !self.mounted && self.running == t }
            guard late else { return }
            print("RD_WEB_NO_BOOT \(t.version)")
            _ = self.bootFailed()
        }
    }

    /// `mounted` – the first screen is up; `started` – the start reached a phase (a trial is kept); `failed` – it did not. True – the page reloads.
    func boot(_ stage: String) -> Bool {
        switch stage {
        case "mounted":
            queue.sync { mounted = true }
            return false
        case "started":
            queue.sync {
                mounted = true
                guard let next = state.started(running) else { return }
                state = next
                try? store.save(state)
                store.sweep(keep: keptNow())
                print("RD_WEB_STARTED \(running?.version ?? "")")
            }
            return false
        case "failed":
            return bootFailed()
        default:
            return false
        }
    }

    /// The trial of this launch did not start: bad, and the page goes back to the last good web app (or the built-in one).
    func bootFailed() -> Bool {
        var target: URL?
        let gaveUp = queue.sync { () -> Bool in
            guard let next = state.failedStart(running) else { return false }
            print("RD_WEB_GAVE_UP \(running?.version ?? "")")
            state = next
            try? store.save(state)
            let back = state.fallback(native: native)
            running = back
            mounted = false
            target = back.map { store.dir($0.version) } ?? builtinDir
            return true
        }
        guard gaveUp, let to = target, let reload = reload else { return false }
        DispatchQueue.main.async { reload(to) }
        return true
    }

    func setAuto(_ on: Bool) {
        queue.sync {
            state.auto = on
            try? store.save(state)
        }
    }

    /// What the web app shows and decides by (`webState`).
    func snapshot() -> [String: Any] {
        func orNull(_ s: String?) -> Any {
            if let s = s { return s }
            return NSNull()
        }
        return queue.sync { () -> [String: Any] in
            return [
                "enabled": enabled,
                "test": test,
                "auto": state.auto,
                "native": native,
                "builtin": builtin,
                "running": orNull(running?.version),
                "current": orNull(state.current?.version),
                "trial": orNull(state.trial?.version),
                "bad": state.bad,
                "failed": orNull(state.failed)
            ]
        }
    }

    private func fetch(_ url: URL, limit: Int, timeout: TimeInterval, _ done: @escaping (Result<Data, RdWebFailure>) -> Void) {
        let request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: timeout)
        URLSession.shared.dataTask(with: request) { data, response, error in
            if let error = error { return done(.failure(RdWebFailure(reason: "network", detail: error.localizedDescription))) }
            if let http = response as? HTTPURLResponse, http.statusCode != 200 {
                return done(.failure(RdWebFailure(reason: "network", detail: "HTTP \(http.statusCode)")))
            }
            guard let data = data, data.count <= limit else { return done(.failure(RdWebFailure(reason: "package", detail: "too large"))) }
            done(.success(data))
        }.resume()
    }

    /// The manifest at the fixed address, its signature checked by the key built in; kept for `install`.
    func check(_ done: @escaping (Result<RdWebManifest, RdWebFailure>) -> Void) {
        guard enabled, let url = URL(string: manifestURL) else { return done(.failure(RdWebFailure(reason: "off", detail: ""))) }
        fetch(url, limit: RdWebLimits.manifestBytes, timeout: 30) { result in
            switch result {
            case .failure(let failure):
                done(.failure(failure))
            case .success(let data):
                do {
                    let m = try RdWebManifest.parse(data)
                    guard m.signed(by: self.publicKey) else { return done(.failure(RdWebFailure(reason: "signature", detail: "manifest"))) }
                    self.queue.sync { self.checked = m }
                    done(.success(m))
                } catch let failure as RdWebFailure {
                    done(.failure(failure))
                } catch {
                    done(.failure(RdWebFailure(reason: "format", detail: "\(error)")))
                }
            }
        }
    }

    /// The version of the last manifest checked: downloaded, its size and sum checked against the signed ones, unpacked by the strict rules,
    /// its own version checked – then the next launch tries it. Refused when the rules of the state say no (also after the download).
    func install(_ version: String, _ done: @escaping (RdWebInstall) -> Void) {
        let start = queue.sync { () -> (RdWebManifest?, String?) in
            guard enabled else { return (nil, "off") }
            guard !installing else { return (nil, "busy") }
            guard let m = checked, m.version == version else { return (nil, nil) }
            if let why = state.refusal(RdWebBundle(version: m.version, minNative: m.minNative), builtin: builtin, native: native) { return (nil, why) }
            installing = true
            return (m, nil)
        }
        if let why = start.1 { return done(.refused(why)) }
        guard let m = start.0 else { return done(.failed(RdWebFailure(reason: "format", detail: "no manifest checked"))) }
        let finish: (RdWebInstall) -> Void = { result in
            self.queue.sync { self.installing = false }
            done(result)
        }
        guard m.signed(by: publicKey), m.url.hasPrefix(packagesPrefix), let url = URL(string: m.url) else {
            return finish(.failed(RdWebFailure(reason: "signature", detail: "package address")))
        }
        fetch(url, limit: RdWebLimits.zipBytes, timeout: 300) { result in
            switch result {
            case .failure(let failure):
                finish(.failed(failure))
            case .success(let zip):
                guard zip.count == m.size, RdWebHash.sha256(zip) == m.sha256 else {
                    return finish(.failed(RdWebFailure(reason: "package", detail: "size or sum")))
                }
                let outcome = self.queue.sync { () -> RdWebInstall in
                    do {
                        let files = try RdZip.files(zip)
                        guard files.contains(where: { $0.name == "index.html" }),
                              RdZip.version(of: files.first(where: { $0.name == "rd-web.json" })?.data) == m.version else {
                            return .failed(RdWebFailure(reason: "package", detail: "not the signed web app"))
                        }
                        let bundle = RdWebBundle(version: m.version, minNative: m.minNative)
                        if let why = self.state.refusal(bundle, builtin: self.builtin, native: self.native) { return .refused(why) }
                        try self.store.write(files, version: m.version)
                        let next = self.state.installed(bundle)
                        do {
                            try self.store.save(next)
                        } catch {
                            return .failed(RdWebFailure(reason: "storage", detail: "\(error)"))
                        }
                        self.state = next
                        self.store.sweep(keep: self.keptNow())
                        print("RD_WEB_INSTALLED \(m.version)")
                        return .installed(m.version)
                    } catch let failure as RdWebFailure {
                        return .failed(failure)
                    } catch {
                        return .failed(RdWebFailure(reason: "storage", detail: "\(error)"))
                    }
                }
                finish(outcome)
            }
        }
    }
}
