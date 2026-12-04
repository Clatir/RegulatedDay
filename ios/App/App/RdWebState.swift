// The phone's own update of its web app (D833, T4500–T4513): which web app a launch loads – pure rules over a small state, no files
// (`RdWebBundles.swift` keeps the state in a file). The web app's choice of a package (`src/mobile/webUpdate.ts`, `decide`) follows the
// same rules. Foundation only – tests/ios/RdWebTests builds it with its tests on the Mac of CI.
import Foundation

/// „1.50.0” – the only form of a version the update knows (the scripts and the web app read it the same way).
enum RdVersion {
    static func parts(_ v: String) -> [Int]? {
        let items = v.split(separator: ".", omittingEmptySubsequences: false)
        guard items.count == 3 else { return nil }
        var out: [Int] = []
        for item in items {
            guard !item.isEmpty, item.count <= 6, item.allSatisfy({ $0.isASCII && $0.isNumber }) else { return nil }
            guard item == "0" || !item.hasPrefix("0"), let n = Int(item) else { return nil }
            out.append(n)
        }
        return out
    }

    /// -1, 0 or 1; nil – either is not a version.
    static func compare(_ a: String, _ b: String) -> Int? {
        guard let x = parts(a), let y = parts(b) else { return nil }
        for i in 0..<3 where x[i] != y[i] {
            return x[i] < y[i] ? -1 : 1
        }
        return 0
    }
}

/// A downloaded web app: its version and the oldest native part it runs on.
struct RdWebBundle: Codable, Equatable {
    var version: String
    var minNative: String
}

/// What the update keeps between launches (`state.json`).
struct RdWebState: Codable, Equatable {
    /// „Aktualizuj automatycznie” (on by default); off – nothing downloaded, the built-in web app from the next launch.
    var auto = true
    /// The downloaded web app that started well last, and the one before it (a second way back).
    var current: RdWebBundle?
    var previous: RdWebBundle?
    /// Downloaded and checked, not started well yet: the next launch tries it once.
    var trial: RdWebBundle?
    /// A launch loaded the trial: if no start was reported, it is given up at the next launch.
    var trialLaunched = false
    /// Versions that did not start – never taken again.
    var bad: [String] = []
    /// The trial this launch gave up (said once to the web app).
    var failed: String?

    static let badKept = 20

    init() {}

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        auto = try c.decodeIfPresent(Bool.self, forKey: .auto) ?? true
        current = try c.decodeIfPresent(RdWebBundle.self, forKey: .current)
        previous = try c.decodeIfPresent(RdWebBundle.self, forKey: .previous)
        trial = try c.decodeIfPresent(RdWebBundle.self, forKey: .trial)
        trialLaunched = try c.decodeIfPresent(Bool.self, forKey: .trialLaunched) ?? false
        bad = try c.decodeIfPresent([String].self, forKey: .bad) ?? []
        failed = try c.decodeIfPresent(String.self, forKey: .failed)
    }

    /// The web app runs on this native part (its `minNative` is not newer).
    static func runs(_ b: RdWebBundle, native: String) -> Bool {
        guard let c = RdVersion.compare(b.minNative, native) else { return false }
        return c <= 0
    }

    /// The versions whose folders are kept (the store removes the others – and never the one running).
    var kept: Set<String> {
        return Set([current, previous, trial].compactMap { $0?.version })
    }

    struct Launch: Equatable {
        /// nil – the built-in web app.
        var use: RdWebBundle?
        var state: RdWebState
    }

    /**
     The web app of a launch: a downloaded one only when it is newer than the built-in one (an .ipa updated by AltStore wins over the older
     downloads – they go) and its folder is whole; „Aktualizuj automatycznie” off – the built-in one; a trial launched before whose start
     was never reported – bad, the last good one instead; a trial – once; else the last good one that runs on this native part.
     */
    func launch(builtin: String, native: String, has: (String) -> Bool) -> Launch {
        var s = self
        s.failed = nil
        s.current = RdWebState.usable(s.current, builtin: builtin, has: has)
        s.previous = RdWebState.usable(s.previous, builtin: builtin, has: has)
        s.trial = RdWebState.usable(s.trial, builtin: builtin, has: has)
        if s.trial == nil { s.trialLaunched = false }
        guard s.auto else { return Launch(use: nil, state: s) }
        if let t = s.trial {
            if s.trialLaunched {
                s = s.givenUp(t.version)
            } else if RdWebState.runs(t, native: native) {
                s.trialLaunched = true
                return Launch(use: t, state: s)
            }
        }
        return Launch(use: s.fallback(native: native), state: s)
    }

    /// A downloaded web app newer than the built-in one, its folder whole; else none (forgotten – the store removes its folder).
    private static func usable(_ b: RdWebBundle?, builtin: String, has: (String) -> Bool) -> RdWebBundle? {
        guard let b = b, let c = RdVersion.compare(b.version, builtin), c > 0, has(b.version) else { return nil }
        return b
    }

    /// The last good downloaded web app that runs on this native part; nil – the built-in one.
    func fallback(native: String) -> RdWebBundle? {
        if let c = current, RdWebState.runs(c, native: native) { return c }
        if let p = previous, RdWebState.runs(p, native: native) { return p }
        return nil
    }

    private func givenUp(_ version: String) -> RdWebState {
        var s = self
        if !s.bad.contains(version) { s.bad.append(version) }
        if s.bad.count > RdWebState.badKept { s.bad.removeFirst(s.bad.count - RdWebState.badKept) }
        s.failed = version
        s.trial = nil
        s.trialLaunched = false
        return s
    }

    /// The web app of this launch started well: a trial is kept – the current one becomes the previous one. nil – nothing changes.
    func started(_ running: RdWebBundle?) -> RdWebState? {
        guard let r = running, let t = trial, t == r, trialLaunched else { return nil }
        var s = self
        s.previous = s.current
        s.current = t
        s.trial = nil
        s.trialLaunched = false
        return s
    }

    /// The web app of this launch did not start (its report, or none in time): a trial is bad. nil – no trial runs (nothing changes).
    func failedStart(_ running: RdWebBundle?) -> RdWebState? {
        guard let r = running, let t = trial, t == r, trialLaunched else { return nil }
        return givenUp(t.version)
    }

    /// Why a checked package is not taken (nil – taken): the switch off, a bad version, not newer than what the phone has, a native part too old.
    func refusal(_ b: RdWebBundle, builtin: String, native: String) -> String? {
        guard auto else { return "off" }
        guard RdVersion.parts(b.version) != nil, RdVersion.parts(b.minNative) != nil else { return "format" }
        if bad.contains(b.version) { return "bad" }
        for have in [builtin, current?.version, trial?.version].compactMap({ $0 }) {
            guard let c = RdVersion.compare(b.version, have), c > 0 else { return "old" }
        }
        guard RdWebState.runs(b, native: native) else { return "native" }
        return nil
    }

    /// A checked package unpacked: the next launch tries it; at most two downloaded web apps – the current one and the new one.
    func installed(_ b: RdWebBundle) -> RdWebState {
        var s = self
        s.trial = b
        s.trialLaunched = false
        s.previous = nil
        return s
    }
}
