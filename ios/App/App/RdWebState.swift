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
    /// A trial whose start failed (or never came): the page went back to the last good web app, whose start says whose fault it was
    /// (T4514) – it starts: the trial is bad; it fails too: the phone's data or storage failed, not the trial (tried again later).
    var suspect: RdWebBundle?
    /// How many times this trial was found not to blame (the last good one failed too, T4514): at `excusesMax` it is bad after all (T4526)
    /// – never a launch after launch of a trial and its way back. A new trial, a kept one or a bad one – from 0.
    var excused = 0
    /// Versions that did not start – never taken again.
    var bad: [String] = []
    /// The trial given up in this launch (said to the web app).
    var failed: String?

    static let badKept = 20
    static let excusesMax = 3

    init() {}

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        auto = try c.decodeIfPresent(Bool.self, forKey: .auto) ?? true
        current = try c.decodeIfPresent(RdWebBundle.self, forKey: .current)
        previous = try c.decodeIfPresent(RdWebBundle.self, forKey: .previous)
        trial = try c.decodeIfPresent(RdWebBundle.self, forKey: .trial)
        trialLaunched = try c.decodeIfPresent(Bool.self, forKey: .trialLaunched) ?? false
        suspect = try c.decodeIfPresent(RdWebBundle.self, forKey: .suspect)
        excused = try c.decodeIfPresent(Int.self, forKey: .excused) ?? 0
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
        return Set([current, previous, trial, suspect].compactMap { $0?.version })
    }

    struct Launch: Equatable {
        /// nil – the built-in web app.
        var use: RdWebBundle?
        var state: RdWebState
    }

    /**
     The web app of a launch: a downloaded one only when it is newer than the built-in one (an .ipa updated by AltStore wins over the older
     downloads – they go) and its folder is whole; „Aktualizuj automatycznie” off – the built-in one; a trial launched before whose start
     was never reported – a suspect, the last good one instead (its start decides); a suspect not decided yet (the app closed during that
     start) – the last good one again; a trial – once; else the last good one that runs on this native part.
     */
    func launch(builtin: String, native: String, has: (String) -> Bool) -> Launch {
        var s = self
        s.failed = nil
        s.current = RdWebState.usable(s.current, builtin: builtin, has: has)
        s.previous = RdWebState.usable(s.previous, builtin: builtin, has: has)
        s.trial = RdWebState.usable(s.trial, builtin: builtin, has: has)
        s.suspect = RdWebState.usable(s.suspect, builtin: builtin, has: has)
        if s.trial == nil { s.trialLaunched = false }
        guard s.auto else { return Launch(use: nil, state: s) }
        if let t = s.trial, s.suspect == nil {
            if s.trialLaunched {
                s = s.suspected(t)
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

    private func suspected(_ t: RdWebBundle) -> RdWebState {
        var s = self
        s.suspect = t
        s.trial = nil
        s.trialLaunched = false
        return s
    }

    /**
     The web app of this launch started well: a trial is kept – the current one becomes the previous one; a suspect (the page went back
     from it to this one) is bad – the same start went well without it. nil – nothing changes.
     */
    func started(_ running: RdWebBundle?) -> RdWebState? {
        var s = self
        // The trial runs only when this launch loaded it (`launch` notes it first) – its launch note may be gone since (`slowStart`, T4532).
        if let r = running, let t = trial, t == r {
            s.previous = s.current
            s.current = t
            s.trial = nil
            s.trialLaunched = false
            s.excused = 0
            return s
        }
        guard let gone = suspect, gone != running else { return nil }
        s.suspect = nil
        return s.condemned(gone.version)
    }

    /// A version that did not start: bad – never taken again – and said once.
    private func condemned(_ version: String) -> RdWebState {
        var s = self
        if !s.bad.contains(version) { s.bad.append(version) }
        if s.bad.count > RdWebState.badKept { s.bad.removeFirst(s.bad.count - RdWebState.badKept) }
        s.failed = version
        s.excused = 0
        return s
    }

    /**
     The web app of this launch did not start (its report, or no first screen in time): a trial becomes a suspect – `reload`, the page goes
     back to the last good one; the last good one failing too (a suspect waits) – the phone's data or storage failed, not the trial: it is
     a trial again, tried at a later launch, never bad for this (T4514). nil – nothing changes.
     */
    func failedStart(_ running: RdWebBundle?) -> (state: RdWebState, reload: Bool)? {
        if let r = running, let t = trial, t == r {
            return (suspected(t), true)
        }
        guard let t = suspect, t != running else { return nil }
        var s = self
        s.suspect = nil
        s.excused += 1
        // Not to blame three times (T4526): bad after all.
        if s.excused >= RdWebState.excusesMax { return (s.condemned(t.version), false) }
        s.trial = t
        s.trialLaunched = false
        return (s, false)
    }

    /**
     The trial's start stopped only on a copy read too slowly (`SlowLoadError`, T4532): the storage's, not the version's – a trial again,
     its launch note gone, so closing the app on „Spróbuj ponownie” never makes it a suspect; counted with the excuses (T4526) once per
     launch (T4539: a retry on the same page finds the note gone). The third launch slow (T4540): never bad while the page runs – the note
     stays, so the next launch gives the trial up (a suspect, bad once the last good one starts); a retry that goes well in this launch
     keeps it (`started`). nil – nothing changes (no trial runs, or this launch counted already).
     */
    func slowStart(_ running: RdWebBundle?) -> RdWebState? {
        guard let r = running, let t = trial, t == r, trialLaunched, excused < RdWebState.excusesMax else { return nil }
        var s = self
        s.excused += 1
        if s.excused < RdWebState.excusesMax { s.trialLaunched = false }
        return s
    }

    /// Why a checked package is not taken (nil – taken): the switch off, a bad version, not newer than what the phone has, a native part too old.
    func refusal(_ b: RdWebBundle, builtin: String, native: String) -> String? {
        guard auto else { return "off" }
        guard RdVersion.parts(b.version) != nil, RdVersion.parts(b.minNative) != nil else { return "format" }
        if bad.contains(b.version) { return "bad" }
        for have in [builtin, current?.version, trial?.version, suspect?.version].compactMap({ $0 }) {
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
        s.suspect = nil
        s.excused = 0
        s.previous = nil
        return s
    }
}

/**
 The time a trial's first screen may take (T4515), counted only while the app is on the screen: iOS keeps a page in the background for
 long, and a switch to another app during a trial launch is no failed start. Seconds of a monotonic clock.
 */
struct RdWatch: Equatable {
    let limit: Double
    private(set) var spent: Double = 0
    /// On the screen since (nil – in the background: the time stands).
    private(set) var since: Double?

    init(limit: Double) {
        self.limit = limit
    }

    mutating func active(_ now: Double) {
        if since == nil { since = now }
    }

    mutating func inactive(_ now: Double) {
        guard let s = since else { return }
        spent += max(0, now - s)
        since = nil
    }

    /// The time left on the screen; nil – in the background (nothing to wait for now).
    func left(_ now: Double) -> Double? {
        guard let s = since else { return nil }
        return max(0, limit - spent - max(0, now - s))
    }
}
