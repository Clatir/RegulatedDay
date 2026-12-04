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
    /// Bytes, never Swift's characters (T4517): a combining mark after „/” makes one character with it, so a split by characters would
    /// miss the „..” before it. ASCII only – the same rule as the scripts, and no normalization or case mapping makes two names one file.
    /// The zip's own bytes (T4527) – never a decoded `String`: a decoder may drop a BOM or mend a sequence, and the name checked would not
    /// be the name written.
    static func unsafe(_ b: [UInt8]) -> String? {
        if b.isEmpty { return "empty" }
        if b.count > RdWebLimits.nameBytes { return "too long" }
        if b.contains(where: { $0 >= 0x80 }) { return "not ASCII" }
        if b.first == 0x2F { return "absolute" }
        if b.last == 0x2F { return "folder entry" }
        if b.contains(where: { $0 < 0x20 || $0 == 0x7F || $0 == 0x5C || $0 == 0x3A }) { return "forbidden character" }
        for part in b.split(separator: 0x2F, omittingEmptySubsequences: false) {
            if part.isEmpty { return "empty part" }
            if Array(part) == [0x2E] || Array(part) == [0x2E, 0x2E] { return "dot part" }
        }
        return nil
    }

    static func unsafe(_ name: String) -> String? {
        return unsafe(Array(name.utf8))
    }

    /// The key two names are one file by (the scripts' `toLowerCase` of an ASCII name): the bytes, A–Z as a–z.
    static func key(_ b: [UInt8]) -> [UInt8] {
        return b.map { $0 >= 0x41 && $0 <= 0x5A ? $0 + 0x20 : $0 }
    }

    static func key(_ name: String) -> [UInt8] {
        return key(Array(name.utf8))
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
        // Names by their bytes (A–Z as a–z) – as the scripts compare them, never by Swift's canonical equality (T4517).
        var seen = Set<[UInt8]>()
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
            // The rules on the bytes as they are (T4527); ASCII by then – the name decodes to the very same bytes.
            if let why = RdWebPath.unsafe(nameBytes) { throw bad("unsafe name \(String(decoding: nameBytes, as: UTF8.self)) (\(why))") }
            let name = String(decoding: nameBytes, as: UTF8.self)
            let key = RdWebPath.key(nameBytes)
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
            let key = RdWebPath.key(f.name)
            for (i, byte) in key.enumerated() where byte == 0x2F {
                let folder = Array(key[0..<i])
                guard !seen.contains(folder) else { throw bad("file where a folder is: \(String(decoding: folder, as: UTF8.self))") }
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

    /// Unpackings in progress – beside `bundles/`, never in it: a sweep of `bundles/` never takes a folder being written (T4519).
    var staging: URL { return root.appendingPathComponent("staging", isDirectory: true) }

    /// A checked package's files written into a new folder of `staging/` – slow, so off the update's queue (T4519); `place` moves it in.
    func stage(_ files: [RdZipFile]) throws -> URL {
        let fm = FileManager.default
        let folder = staging.appendingPathComponent(UUID().uuidString, isDirectory: true)
        do {
            try fm.createDirectory(at: folder, withIntermediateDirectories: true, attributes: nil)
            let base = folder.standardizedFileURL.path + "/"
            for f in files {
                guard RdWebPath.unsafe(f.name) == nil else { throw RdWebFailure(reason: "package", detail: "unsafe name") }
                let dest = folder.appendingPathComponent(f.name).standardizedFileURL
                guard dest.path.hasPrefix(base) else { throw RdWebFailure(reason: "package", detail: "outside the folder") }
                try fm.createDirectory(at: dest.deletingLastPathComponent(), withIntermediateDirectories: true, attributes: nil)
                try f.data.write(to: dest, options: .atomic)
            }
            return folder
        } catch {
            try? fm.removeItem(at: folder)
            if let failure = error as? RdWebFailure { throw failure }
            throw RdWebFailure(reason: "storage", detail: "\(error)")
        }
    }

    /// A staged folder as the folder of `version` – one move: never half a web app in its place.
    func place(_ folder: URL, version: String) throws {
        let fm = FileManager.default
        do {
            try fm.createDirectory(at: bundles, withIntermediateDirectories: true, attributes: nil)
            let target = dir(version)
            if fm.fileExists(atPath: target.path) { try fm.removeItem(at: target) }
            try fm.moveItem(at: folder, to: target)
        } catch {
            try? fm.removeItem(at: folder)
            throw RdWebFailure(reason: "storage", detail: "\(error)")
        }
    }

    /// What an unpacking cut short left (the launch – no unpacking runs yet).
    func clearStaging() {
        try? FileManager.default.removeItem(at: staging)
    }

    /// `stage` and `place` at once (the tests).
    func write(_ files: [RdZipFile], version: String) throws {
        try place(try stage(files), version: version)
    }
}

enum RdWebInstall: Equatable {
    case installed(String)
    case refused(String)
    case failed(RdWebFailure)
}

/// The update at run time: the web app of this launch, the boot signals, the check and the download. The state changes on one queue, in
/// short steps only – the download and the unpacking run off it, so the main thread never waits for them (T4519).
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
    /// The first screen of a trial must come in this time on the screen (T4515), else the page goes back to the last good web app.
    let watchdogSeconds: Double
    /// A monotonic clock in seconds (the watch of a trial; the tests set their own).
    var clock: () -> Double = { ProcessInfo.processInfo.systemUptime }

    private let queue = DispatchQueue(label: "app.regulatedday.web")
    /// Loads another web app into the page (the bridge's `setServerBasePath`) – set by the view controller (`setReload`); written and read
    /// on the queue only (T4531).
    private var reload: ((URL) -> Void)?
    private var state: RdWebState
    /// The state in memory is not on the disk yet (a write failed): written again at the next call (T4516).
    private var dirty = false
    private var running: RdWebBundle?
    private var mounted = false
    /// The web app `failNow` reloaded the page away from (T4541): only its late report of a failure goes unanswered – the page goes anyway.
    private var reloadedFrom: String?
    private var installing = false
    private var checked: RdWebManifest?
    // The watch of a trial's first screen – the main thread only.
    private var watch: RdWatch?
    private var watched: RdWebBundle?
    private var watchItem: DispatchWorkItem?
    private let pause: () -> Void

    convenience init(store: RdWebStore, bundle: Bundle, environment: [String: String]) {
        let nativeVersion = bundle.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""
        let dir = bundle.url(forResource: "public", withExtension: nil)
        let builtinVersion = RdZip.version(of: dir.flatMap { try? Data(contentsOf: $0.appendingPathComponent("rd-web.json")) }) ?? nativeVersion
        self.init(store: store, native: nativeVersion, builtin: builtinVersion, builtinDir: dir, environment: environment)
    }

    /// `pause` – between two tries of a write (T4529; the tests count them).
    init(store: RdWebStore, native: String, builtin: String, builtinDir: URL?, environment: [String: String], pause: @escaping () -> Void = { _ = usleep(30_000) }) {
        self.store = store
        self.pause = pause
        self.native = native
        self.builtin = builtin
        self.builtinDir = builtinDir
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

    /// How the view controller loads another web app into the page (main thread; kept on the queue – T4531).
    func setReload(_ load: ((URL) -> Void)?) {
        queue.sync { reload = load }
    }

    /**
     The state of a step written (T4516) – three tries 30 ms apart (T4529), so a moment of the storage passes; false – logged, and the
     state in memory written again at the next call of the web app (`flush`). A step that must not stand without its write (the switch, an
     installed package) undoes itself. On the queue: one step holds it at most 60 ms (a `flush` before it adds no pause, T4536).
     */
    @discardableResult
    private func persist() -> Bool {
        return write(tries: 3)
    }

    /// A state not written before goes now – once, no pause (T4536): the step after it tries again with its own pauses. On the queue.
    private func flush() {
        if dirty { write(tries: 1) }
    }

    @discardableResult
    private func write(tries: Int) -> Bool {
        var last = ""
        for attempt in 0..<tries {
            if attempt > 0 { pause() }
            do {
                try store.save(state)
                dirty = false
                return true
            } catch {
                last = "\(error)"
            }
        }
        dirty = true
        print("RD_WEB_SAVE_FAILED \(last)")
        return false
    }

    /// The folder this launch loads (nil – the built-in one); the state moved on (a trial launched, a suspect) is kept first.
    func launchDirectory() -> URL? {
        return queue.sync { () -> URL? in
            store.clearStaging()
            guard enabled else {
                running = nil
                return nil
            }
            let before = state
            let plan = state.launch(builtin: builtin, native: native, has: { self.store.has($0) })
            var use = plan.use
            state = plan.state
            if !persist() && use != nil && use == state.trial {
                // A trial whose launch could not be noted would be tried again and again: the last good one instead.
                state.trialLaunched = false
                use = state.fallback(native: native)
            }
            running = use
            mounted = false
            store.sweep(keep: keptNow())
            if let s = state.suspect, before.suspect == nil { print("RD_WEB_TRIAL_FAILED \(s.version)") }
            print("RD_WEB_LAUNCH \(use?.version ?? "builtin")")
            return use.map { store.dir($0.version) }
        }
    }

    /// A trial loaded: its first screen must come in `watchdogSeconds` on the screen (T4515), else the page goes back now. Main thread.
    func watchTrial(active: Bool) {
        let trial = queue.sync { () -> RdWebBundle? in
            guard let r = running, state.trial == r else { return nil }
            return r
        }
        guard let t = trial else { return }
        watched = t
        watch = RdWatch(limit: watchdogSeconds)
        foreground(active)
    }

    /// The app came on the screen or left it (the view controller passes UIApplication's notifications): the watch counts only on it. Main thread.
    func foreground(_ active: Bool) {
        guard var w = watch else { return }
        let now = clock()
        watchItem?.cancel()
        watchItem = nil
        if active { w.active(now) } else { w.inactive(now) }
        watch = w
        guard let left = w.left(now) else { return }
        let item = DispatchWorkItem { [weak self] in self?.watchFired() }
        watchItem = item
        DispatchQueue.main.asyncAfter(deadline: .now() + left, execute: item)
    }

    /// The watch's time on the screen is up (`watchFired` – the main thread; the tests call it with their clock).
    func watchFired() {
        guard let t = watched, let w = watch else { return }
        if let left = w.left(clock()), left > 0.05 {
            // Woken before the time on the screen is up: wait for the rest.
            foreground(true)
            return
        }
        guard w.left(clock()) != nil else { return }
        stopWatch()
        // One step on the queue (T4524): a first screen that comes meanwhile is never undone by a late watch.
        let back = queue.sync { () -> (to: URL, load: (URL) -> Void)? in
            guard !mounted, running == t else { return nil }
            print("RD_WEB_NO_BOOT \(t.version)")
            return failNow()
        }
        if let b = back { b.load(b.to) }
    }

    private func stopWatch() {
        watchItem?.cancel()
        watchItem = nil
        watch = nil
        watched = nil
    }

    /// The web app loaded now – the version its page names itself by (`pageVersion` of the web app, T4524). On the queue.
    private func loaded() -> String {
        return running?.version ?? builtin
    }

    /// A signal of the web app loaded last (T4524): a late one of a page reloaded away from – or one with no version – is ignored, never
    /// taken for the verdict on the web app that replaced it. On the queue.
    private func speaks(_ stage: String, _ page: String?) -> Bool {
        if let p = page, p == loaded() { return true }
        print("RD_WEB_STALE_SIGNAL \(stage) \(page ?? "none") \(loaded())")
        return false
    }

    /// `mounted` – the first screen is up; `started` – the start reached a phase (a trial is kept, a suspect is bad); `failed` – it did not;
    /// `slow` – it stopped on a copy read too slowly (T4532). `page` – the web app that sends it (T4524). True – the page reloads.
    func boot(_ stage: String, page: String?) -> Bool {
        switch stage {
        case "mounted":
            let first = queue.sync { () -> Bool in
                guard speaks(stage, page) else { return false }
                mounted = true
                return true
            }
            if first { DispatchQueue.main.async { [weak self] in self?.stopWatch() } }
            return false
        case "started":
            queue.sync {
                flush()
                guard speaks(stage, page) else { return }
                mounted = true
                guard let next = state.started(running) else { return }
                let gone = next.failed != nil && next.failed != state.failed ? next.failed : nil
                state = next
                // The folders go only once the state that drops them is on the disk.
                if persist() { store.sweep(keep: keptNow()) }
                if let v = gone {
                    print("RD_WEB_GAVE_UP \(v)")
                } else {
                    print("RD_WEB_STARTED \(running?.version ?? "")")
                }
            }
            return false
        case "slow":
            // The copy read too slowly (T4532): no verdict on the version – a trial stays a trial, counted with the excuses once per launch
            // (T4539); the third launch – given up at the next one, never while its page runs (T4540).
            queue.sync {
                flush()
                guard speaks(stage, page), let next = state.slowStart(running) else { return }
                state = next
                persist()
                print("RD_WEB_SLOW \(running?.version ?? "") \(next.excused)")
            }
            return false
        case "failed":
            return bootFailed(page: page)
        default:
            return false
        }
    }

    /// The web app's report of its failed start (`page` – the web app that sends it, T4524). True – the page reloads (or goes anyway).
    func bootFailed(page: String?) -> Bool {
        var replaced = false
        let back = queue.sync { () -> (to: URL, load: (URL) -> Void)? in
            guard speaks("failed", page) else {
                replaced = page != nil && page == reloadedFrom
                return nil
            }
            return failNow()
        }
        // A page reloaded away from goes anyway (T4533): no failure's screen flashing on it, never counted (D890). Another page not loaded
        // now, or no page – no reload is coming for it (T4541): its screen as always, never „Uruchamianie…” forever.
        if replaced { return true }
        guard let b = back else { return false }
        // The watch fires on the main thread; the web app's report comes on the plugin's.
        if Thread.isMainThread {
            b.load(b.to)
        } else {
            DispatchQueue.main.async { b.load(b.to) }
        }
        return true
    }

    /**
     The start of this launch's web app failed (T4514): a trial – a suspect, the page goes back to the last good web app (or the built-in
     one) at once, and that one's start says whose fault it was; the last good one failing too – the trial is not to blame (a trial again,
     tried at a later launch; the third time – bad, T4526) and the page stays: its start's failure is said as always. On the queue; the
     folder to load and how – run off the queue.
     */
    private func failNow() -> (to: URL, load: (URL) -> Void)? {
        flush()
        guard let r = state.failedStart(running) else { return nil }
        guard r.reload else {
            let gone = r.state.failed != nil && r.state.failed != state.failed ? r.state.failed : nil
            state = r.state
            if persist() { store.sweep(keep: keptNow()) }
            if let v = gone {
                print("RD_WEB_GAVE_UP \(v)")
            } else {
                print("RD_WEB_NOT_TO_BLAME \(r.state.trial?.version ?? "")")
            }
            return nil
        }
        let fallback = r.state.fallback(native: native)
        guard let to = fallback.map({ store.dir($0.version) }) ?? builtinDir, let load = reload else { return nil }
        print("RD_WEB_TRIAL_FAILED \(running?.version ?? "")")
        state = r.state
        persist()
        reloadedFrom = loaded()
        running = fallback
        mounted = false
        return (to, load)
    }

    /// „Aktualizuj automatycznie”; false – not written (the switch stays as it was, T4516).
    func setAuto(_ on: Bool) -> Bool {
        return queue.sync { () -> Bool in
            flush()
            let before = state
            state.auto = on
            if persist() { return true }
            state = before
            return false
        }
    }

    /// What the web app shows and decides by (`webState`).
    func snapshot() -> [String: Any] {
        func orNull(_ s: String?) -> Any {
            if let s = s { return s }
            return NSNull()
        }
        return queue.sync { () -> [String: Any] in
            flush()
            return [
                "enabled": enabled,
                "test": test,
                "auto": state.auto,
                "native": native,
                "builtin": builtin,
                "running": orNull(running?.version),
                "current": orNull(state.current?.version),
                "trial": orNull(state.trial?.version),
                // A trial that did not start, waiting for the verdict: never downloaded again, its own state for the web app (T4528, T4535).
                "suspect": orNull(state.suspect?.version),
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
        queue.sync { flush() }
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
            flush()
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
                finish(self.unpack(zip, of: m))
            }
        }
    }

    /// A downloaded package of `m` checked, unpacked and written off the queue (slow); the queue only for the refusal, the move and the state.
    func unpack(_ zip: Data, of m: RdWebManifest) -> RdWebInstall {
        guard zip.count == m.size, RdWebHash.sha256(zip) == m.sha256 else {
            return .failed(RdWebFailure(reason: "package", detail: "size or sum"))
        }
        let bundle = RdWebBundle(version: m.version, minNative: m.minNative)
        let staged: URL
        do {
            let files = try RdZip.files(zip)
            guard files.contains(where: { $0.name == "index.html" }),
                  RdZip.version(of: files.first(where: { $0.name == "rd-web.json" })?.data) == m.version else {
                return .failed(RdWebFailure(reason: "package", detail: "not the signed web app"))
            }
            staged = try store.stage(files)
        } catch let failure as RdWebFailure {
            return .failed(failure)
        } catch {
            return .failed(RdWebFailure(reason: "storage", detail: "\(error)"))
        }
        return queue.sync { () -> RdWebInstall in
            flush()
            if let why = state.refusal(bundle, builtin: builtin, native: native) {
                try? FileManager.default.removeItem(at: staged)
                return .refused(why)
            }
            do {
                try store.place(staged, version: m.version)
            } catch let failure as RdWebFailure {
                return .failed(failure)
            } catch {
                return .failed(RdWebFailure(reason: "storage", detail: "\(error)"))
            }
            let before = state
            state = before.installed(bundle)
            guard persist() else {
                // Not noted, not tried: its folder goes at the next sweep.
                state = before
                return .failed(RdWebFailure(reason: "storage", detail: "state"))
            }
            store.sweep(keep: keptNow())
            print("RD_WEB_INSTALLED \(m.version)")
            return .installed(m.version)
        }
    }
}
