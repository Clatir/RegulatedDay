// The Swift tests of the phone's own update of its web app (D833, T4500–T4513): ios/App/App/RdWebState.swift and RdWebBundles.swift built
// with this file on CI's Mac (tests/ios/run.sh) and run against fixtures the scripts of CI make (tests/ios/make-fixtures.mjs) – the package
// and the signature of Node read by CryptoKit and the phone's zip rules, every zip that breaks a rule refused, the choice of a launch.
import Foundation

var passed = 0
var failed = 0

func check(_ ok: Bool, _ what: String, line: Int = #line) {
    if ok {
        passed += 1
    } else {
        failed += 1
        print("FAIL (line \(line)): \(what)")
    }
}

guard CommandLine.arguments.count > 1 else {
    print("usage: rdweb-tests <fixtures folder>")
    exit(2)
}
let fixtures = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
func read(_ name: String) -> Data {
    guard let data = try? Data(contentsOf: fixtures.appendingPathComponent(name)) else {
        print("FAIL: no fixture \(name)")
        exit(1)
    }
    return data
}
func text(_ name: String) -> String {
    return String(decoding: read(name), as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
}

// MARK: Versions

check(RdVersion.compare("1.50.0", "1.49.9") == 1, "1.50.0 > 1.49.9")
check(RdVersion.compare("1.9.0", "1.10.0") == -1, "1.9.0 < 1.10.0")
check(RdVersion.compare("2.0.0", "2.0.0") == 0, "equal")
check(RdVersion.compare("1.50", "1.50.0") == nil, "two parts – not a version")
check(RdVersion.compare("1.50.0-beta.1", "1.50.0") == nil, "a suffix – not a version")
check(RdVersion.compare("01.2.3", "1.2.3") == nil, "a leading zero – not a version")

// MARK: The manifest and its signature (made by Node)

let key = text("public-key.txt")
let otherKey = text("other-key.txt")
do {
    let m = try RdWebManifest.parse(read("phone-web.json"))
    check(m.version == "1.51.0" && m.minNative == "1.50.0", "the manifest's fields")
    check(m.url == "https://github.com/Clatir/RegulatedDay/releases/download/v1.51.0/Regulated-Day-web.zip", "the package's address")
    check(m.url.hasPrefix(RdWebSource.packages), "the address is where packages may come from")
    check(m.signed(by: key), "Node's Ed25519 signature verifies in CryptoKit")
    check(!m.signed(by: otherKey), "another key – refused")
    check(!m.signed(by: RdWebKey.placeholder), "the placeholder – refused")
    let tampered = try RdWebManifest.parse(read("phone-web-tampered.json"))
    check(!tampered.signed(by: key), "a changed version – the signature fails")
    let foreign = try RdWebManifest.parse(read("phone-web-other-key.json"))
    check(!foreign.signed(by: key), "signed with another key – refused")
    let zip = read("good.zip")
    check(zip.count == m.size, "the size of the zip is the signed one")
    check(RdWebHash.sha256(zip) == m.sha256, "SHA-256 of the zip is the signed one")
    var changed = zip
    changed[100] ^= 1
    check(RdWebHash.sha256(changed) != m.sha256, "a changed byte – another sum")
} catch {
    check(false, "the manifest parses: \(error)")
}
for broken in ["{}", "[]", "{\"format\":1,\"version\":\"1.51\",\"minNative\":\"1.50.0\",\"url\":\"https://x\",\"size\":1,\"sha256\":\"\",\"signature\":\"\"}"] {
    check((try? RdWebManifest.parse(Data(broken.utf8))) == nil, "a manifest of a wrong form – refused: \(broken)")
}

// MARK: The zip (the phone's rules)

do {
    let files = try RdZip.files(read("good.zip"))
    let expected = (try JSONSerialization.jsonObject(with: read("good-files.json"))) as? [[String: String]] ?? []
    check(files.map { $0.name } == expected.map { $0["name"] ?? "" }, "the names Node wrote, in order")
    check(files.map { RdWebHash.sha256($0.data) } == expected.map { $0["sha256"] ?? "" }, "the contents Node wrote (stored, deflated, empty)")
    check(RdZip.version(of: files.first(where: { $0.name == "rd-web.json" })?.data) == "1.51.0", "the web app's own version")
} catch {
    check(false, "the good zip reads: \(error)")
}
let evil = (try? JSONSerialization.jsonObject(with: read("evil.json"))) as? [String] ?? []
check(evil.count >= 20, "the zips that break the rules are there (also a combining mark after „/”, NFC and NFD of one name – T4517)")
for name in evil {
    do {
        _ = try RdZip.files(read(name))
        check(false, "\(name) must be refused")
    } catch let failure as RdWebFailure {
        check(failure.reason == "package", "\(name): refused as a package")
    } catch {
        check(false, "\(name): another error \(error)")
    }
}
for (name, why) in [("../evil.js", "dot part"), ("a/../../b", "dot part"), ("/etc/passwd", "absolute"), ("C:/x", "forbidden character"), ("a\\b", "forbidden character"), ("a//b", "empty part"), ("a/", "folder entry"), ("", "empty")] {
    check(RdWebPath.unsafe(name) == why, "path traversal: \(name) – \(why)")
}
// T4517: „/” with a combining mark is one Swift character – a split by characters saw no „..” here; bytes do. NFC and NFD – one Swift
// string, two names for the scripts: ASCII only, both refused.
for name in ["../\u{301}x.js", "assets/\u{301}/../../evil.js", "a/b/żółć.txt", "e\u{301}.txt", "\u{e9}.txt"] {
    check(RdWebPath.unsafe(name) == "not ASCII", "not ASCII: \(name.unicodeScalars.map { String($0.value, radix: 16) })")
}
check(RdWebPath.key("Assets/X.js") == RdWebPath.key("assets/x.JS"), "one file whatever the case of A–Z")
check(RdWebPath.key("e\u{301}.txt") != RdWebPath.key("\u{e9}.txt"), "names compared by bytes, never by canonical equality")
// T4527: the zip's own bytes – a BOM a decoder would drop, a lone continuation byte it would refuse or mend: not ASCII, as in the scripts.
check(RdWebPath.unsafe([0xEF, 0xBB, 0xBF] + Array("index.html".utf8)) == "not ASCII", "a BOM before the name – refused on the bytes")
check(RdWebPath.unsafe([0x61, 0x80, 0x2E, 0x6A, 0x73]) == "not ASCII", "no UTF-8 – refused on the bytes")
check(RdWebPath.key([0x41, 0x2F, 0x62]) == [0x61, 0x2F, 0x62], "the key of the bytes – A–Z as a–z")
for name in ["index.html", "assets/index-AbC.js", ".well-known/x", "a/b/a b~1.txt", "a/..b/c.."] {
    check(RdWebPath.unsafe(name) == nil, "a safe name: \(name)")
}

// MARK: The store (files of a checked package)

let temp = FileManager.default.temporaryDirectory.appendingPathComponent("rdweb-\(UUID().uuidString)", isDirectory: true)
let store = RdWebStore(root: temp)
do {
    let files = try RdZip.files(read("good.zip"))
    try store.write(files, version: "1.51.0")
    check(store.has("1.51.0"), "the written folder is whole")
    check(!store.has("1.52.0"), "no folder – not whole")
    let back = try Data(contentsOf: store.dir("1.51.0").appendingPathComponent("assets/font.bin"))
    check(back == files.first(where: { $0.name == "assets/font.bin" })?.data, "a file written as it was")
    check((try? store.write([RdZipFile(name: "../evil.js", data: Data())], version: "1.52.0")) == nil, "an unsafe name is never written")
    check(!FileManager.default.fileExists(atPath: temp.appendingPathComponent("bundles/evil.js").path), "nothing outside the folder")
    check(!store.has("1.52.0"), "a refused package leaves no folder")
    try store.write(files, version: "1.50.5")
    store.sweep(keep: ["1.51.0"])
    check(store.has("1.51.0") && !store.has("1.50.5"), "the sweep keeps only the kept folders")
    // T4519: unpacked off the queue into `staging/` – a sweep meanwhile never takes it; the move puts it in place.
    let staged = try store.stage(files)
    store.sweep(keep: [])
    check(FileManager.default.fileExists(atPath: staged.appendingPathComponent("index.html").path), "a sweep leaves a package being unpacked")
    try store.place(staged, version: "1.52.0")
    check(store.has("1.52.0") && !FileManager.default.fileExists(atPath: staged.path), "staged, then moved in place")
    _ = try store.stage(files)
    store.clearStaging()
    check(!FileManager.default.fileExists(atPath: store.staging.path), "an unpacking cut short goes at the launch")
    var s = RdWebState()
    s.trial = RdWebBundle(version: "1.51.0", minNative: "1.50.0")
    s.bad = ["1.50.9"]
    try store.save(s)
    check(store.load() == s, "the state read back as written")
    try Data("{\"auto\":false}".utf8).write(to: store.stateFile)
    check(store.load().auto == false && store.load().bad.isEmpty, "a state of fewer fields – the rest by default")
    try Data("zepsute".utf8).write(to: store.stateFile)
    check(store.load() == RdWebState(), "an unreadable state – the first one")
} catch {
    check(false, "the store works: \(error)")
}
try? FileManager.default.removeItem(at: temp)

// MARK: The choice of a launch and the way back

let b50_5 = RdWebBundle(version: "1.50.5", minNative: "1.50.0")
let b51 = RdWebBundle(version: "1.51.0", minNative: "1.50.0")
let b52 = RdWebBundle(version: "1.52.0", minNative: "1.52.0")
let all: (String) -> Bool = { _ in true }

do {
    // A trial is tried once; started well – it becomes the current one.
    var s = RdWebState()
    s.current = b50_5
    s = s.installed(b51)
    var l = s.launch(builtin: "1.50.0", native: "1.50.0", has: all)
    check(l.use == b51 && l.state.trialLaunched, "a trial – loaded once, its launch noted")
    let kept = l.state.started(b51)
    check(kept?.current == b51 && kept?.previous == b50_5 && kept?.trial == nil, "started: the trial is current, the old current previous")
    check(l.state.started(b50_5) == nil, "a start of another web app keeps nothing")

    // A trial launched before whose start never came: a suspect, the last good one; its start makes the trial bad (T4514).
    l = l.state.launch(builtin: "1.50.0", native: "1.50.0", has: all)
    check(l.use == b50_5, "no start reported – the next launch goes back to the last good one")
    check(l.state.suspect == b51 && l.state.trial == nil && l.state.bad.isEmpty, "the trial is a suspect – not bad yet")
    check(l.state.kept.contains("1.51.0"), "a suspect's folder is kept until its verdict")
    check(l.state.refusal(b51, builtin: "1.50.0", native: "1.50.0") == "old", "a suspect is not downloaded again")
    // The app closed during the last good one's start: the suspect waits, the last good one again.
    let again = l.state.launch(builtin: "1.50.0", native: "1.50.0", has: all)
    check(again.use == b50_5 && again.state.suspect == b51, "a suspect not decided – the last good one again, never the suspect")
    let judged = l.state.started(b50_5)
    check(judged?.bad == ["1.51.0"] && judged?.failed == "1.51.0" && judged?.suspect == nil, "the last good one started – the trial is bad, said once")
    check(judged?.refusal(b51, builtin: "1.50.0", native: "1.50.0") == "bad", "a bad version is never taken again")
    check(judged?.launch(builtin: "1.50.0", native: "1.50.0", has: all).state.failed == nil, "said once only")

    // A failed start reported in the session: a suspect, the way back now; the built-in one starts – bad.
    var t = RdWebState().installed(b51)
    t = t.launch(builtin: "1.50.0", native: "1.50.0", has: all).state
    let back = t.failedStart(b51)
    check(back?.reload == true && back?.state.suspect == b51 && back?.state.bad.isEmpty == true, "failed: a suspect, the page goes back")
    check(back?.state.fallback(native: "1.50.0") == nil, "back to the built-in one")
    check(back?.state.started(nil)?.bad == ["1.51.0"], "the built-in one started where the trial did not – bad")
    // The way back fails too (SlowLoadError, the keychain, the storage – the phone's, not the trial's): not bad, tried again later.
    let both = back?.state.failedStart(nil)
    check(both?.reload == false, "the last good one failing – the page stays, its failure is said")
    check(both?.state.bad.isEmpty == true && both?.state.suspect == nil && both?.state.trial == b51 && both?.state.trialLaunched == false, "not the trial's fault – a trial again, never bad")
    check(both?.state.launch(builtin: "1.50.0", native: "1.50.0", has: all).use == b51, "the next launch tries it again")
    check(t.failedStart(nil) == nil, "the built-in web app failing with no trial nor suspect changes nothing")
    check(RdWebState().failedStart(b51) == nil, "no trial – nothing given up")
}

do {
    // T4526: not to blame three times – bad after all; never a launch after launch of a trial and its way back.
    var s = RdWebState().installed(b51)
    for _ in 0..<2 {
        s = s.launch(builtin: "1.50.0", native: "1.50.0", has: all).state
        s = s.failedStart(b51)!.state
        s = s.failedStart(nil)!.state
    }
    check(s.trial == b51 && s.bad.isEmpty && s.excused == 2, "twice not to blame – a trial still")
    let encoded = try? JSONEncoder().encode(s)
    check(encoded.flatMap { try? JSONDecoder().decode(RdWebState.self, from: $0) }?.excused == 2, "the count kept across launches")
    s = s.launch(builtin: "1.50.0", native: "1.50.0", has: all).state
    s = s.failedStart(b51)!.state
    let third = s.failedStart(nil)
    check(third?.reload == false && third?.state.bad == ["1.51.0"] && third?.state.failed == "1.51.0", "the third time – bad, said once")
    check(third?.state.trial == nil && third?.state.suspect == nil && third?.state.excused == 0, "nothing of it left to try")
    // A trial kept or a new one – counted from 0.
    var kept = RdWebState().installed(b51)
    kept = kept.launch(builtin: "1.50.0", native: "1.50.0", has: all).state
    kept = kept.failedStart(b51)!.state.failedStart(nil)!.state
    kept = kept.launch(builtin: "1.50.0", native: "1.50.0", has: all).state
    check(kept.started(b51)?.excused == 0, "kept – the count goes")
    check(kept.installed(RdWebBundle(version: "1.51.1", minNative: "1.50.0")).excused == 0, "a new trial – from 0")
    let old = try? JSONDecoder().decode(RdWebState.self, from: Data("{\"auto\":true,\"bad\":[]}".utf8))
    check(old?.excused == 0, "a state written before the count – 0")
}

do {
    // T4532: a copy read too slowly on the trial – no verdict, a trial again; counted once per launch (T4539); the third launch – given up
    // at the next one, never while its page runs (T4540).
    var s = RdWebState().installed(b51)
    s = s.launch(builtin: "1.50.0", native: "1.50.0", has: all).state
    check(s.slowStart(b50_5) == nil && RdWebState().slowStart(nil) == nil, "no trial running – nothing")
    s = s.slowStart(b51)!
    check(s.trial == b51 && !s.trialLaunched && s.suspect == nil && s.bad.isEmpty && s.excused == 1, "slow – a trial again, its launch note gone")
    check(s.launch(builtin: "1.50.0", native: "1.50.0", has: all).use == b51, "closed on „Spróbuj ponownie” – the next launch tries it again")
    check(s.started(b51)?.current == b51, "the retry went well – kept")
    check(s.failedStart(b51)?.reload == true, "the retry failed otherwise – a suspect, the page goes back")
    // „Spróbuj ponownie” (the page reloaded) slow again in the same launch: counted once.
    check(s.slowStart(b51) == nil, "the same launch – not counted again")
    s = s.launch(builtin: "1.50.0", native: "1.50.0", has: all).state.slowStart(b51)!
    check(s.excused == 2 && s.slowStart(b51) == nil, "the second launch – counted once")
    s = s.launch(builtin: "1.50.0", native: "1.50.0", has: all).state
    let third = s.slowStart(b51)!
    check(third.bad.isEmpty && third.failed == nil && third.trial == b51 && third.excused == 3, "the third launch slow – never bad while its page runs")
    check(third.trialLaunched && third.slowStart(b51) == nil, "the note stays – the next launch gives it up; nothing more counted")
    check(third.started(b51)?.current == b51 && third.started(b51)?.excused == 0, "a retry that goes well in this launch – kept after all")
    let next = third.launch(builtin: "1.50.0", native: "1.50.0", has: all)
    check(next.use == nil && next.state.suspect == b51, "the next launch – the trial given up, a suspect; the built-in one")
    check(next.state.started(nil)?.bad == ["1.51.0"], "the last good one started – bad, a trial forever slow never stays")
    check(next.state.failedStart(nil)?.state.bad == ["1.51.0"], "the last good one failing too – bad all the same (the excuses used up)")
}

do {
    // T4515: the first screen of a trial is waited for only on the screen – time in the background does not count.
    var w = RdWatch(limit: 20)
    check(w.left(0) == nil, "not on the screen yet – nothing to wait for")
    w.active(0)
    check(w.left(5) == 15, "on the screen – counted")
    w.inactive(5)
    check(w.left(500) == nil, "in the background – the time stands")
    w.active(500)
    check(w.left(500) == 15 && w.left(510) == 5 && w.left(530) == 0, "back on the screen – the rest only")
}

do {
    // The update at run time (T4514–T4516): a store of its own, the key of the app, a clock of the test.
    let root = FileManager.default.temporaryDirectory.appendingPathComponent("rdweb-run-\(UUID().uuidString)", isDirectory: true)
    let runStore = RdWebStore(root: root)
    let files = try RdZip.files(read("good.zip"))
    try runStore.write(files, version: "1.51.0")
    try runStore.write(files, version: "1.50.5")
    var first = RdWebState()
    first.current = b50_5
    first = first.installed(b51)
    try runStore.save(first)
    var now = 0.0
    var reloaded: [String] = []
    var pauses = 0
    let make = { () -> RdWeb in
        let w = RdWeb(store: runStore, native: "1.50.0", builtin: "1.50.0", builtinDir: root, environment: [:], pause: { pauses += 1 })
        w.clock = { now }
        // Kept on the update's queue (T4531).
        w.setReload { reloaded.append($0.lastPathComponent) }
        return w
    }
    // A trial on the screen 5 s, 10 min in the background, back: no failure before 20 s on the screen.
    var web = make()
    check(web.enabled, "the app's key – the update on")
    check(web.launchDirectory()?.lastPathComponent == "1.51.0", "the trial loaded")
    web.watchTrial(active: true)
    now = 5
    web.foreground(false)
    now = 605
    web.foreground(true)
    now = 610
    web.watchFired()
    check(runStore.load().suspect == nil && reloaded.isEmpty, "10 min in the background – no failed start (T4515)")
    now = 621
    web.watchFired()
    check(runStore.load().suspect == b51 && reloaded == ["1.50.5"], "20 s on the screen without a first screen – back to the last good one")
    // T4524: the trial's page, late (its start had come before the reload took it away) – never the verdict on the last good one.
    // T4533: the page goes anyway – "reloading", no failure's screen on it; never a verdict.
    check(web.boot("failed", page: "1.51.0") == true && runStore.load().suspect == b51 && runStore.load().trial == nil, "a late failure of the trial's page – ignored, the page goes")
    check(web.boot("failed", page: nil) == false && runStore.load().suspect == b51, "a failure of no known page – its screen as always, no verdict")
    // T4541: a page neither loaded now nor reloaded away from – no reload is coming for it: its failure's screen, never „Uruchamianie…”.
    check(web.boot("failed", page: "1.49.0") == false && runStore.load().suspect == b51, "a failure of another page – its screen as always")
    _ = web.boot("started", page: "1.51.0")
    check(runStore.load().suspect == b51 && runStore.load().bad.isEmpty, "a late start of the trial's page – ignored")
    _ = web.boot("started", page: nil)
    check(runStore.load().suspect == b51 && runStore.load().bad.isEmpty, "a signal with no page – ignored")
    check(reloaded == ["1.50.5"], "nothing reloaded by a late signal")
    // T4528: the suspect is said to the web app – for its choice a trial still.
    check((web.snapshot()["suspect"] as? String) == "1.51.0", "the suspect in the state for the web app")
    // A write that fails (a folder where state.json goes): the step stays in memory and is written at the next call (T4516).
    let blocker = runStore.stateFile.appendingPathComponent("x")
    try? FileManager.default.removeItem(at: runStore.stateFile)
    try FileManager.default.createDirectory(at: blocker, withIntermediateDirectories: true, attributes: nil)
    let paused = pauses
    _ = web.boot("started", page: "1.50.5")
    check(pauses - paused == 2, "a failed write – three tries with a pause between them (T4529)")
    let flushed = pauses
    _ = web.snapshot()
    check(pauses == flushed, "a write left from before – tried once at the next call, no pause holding the queue (T4536)")
    check(web.setAuto(false) == false && (web.snapshot()["auto"] as? Bool) == true, "the switch not written – it stays as it was")
    try FileManager.default.removeItem(at: runStore.stateFile)
    _ = web.snapshot()
    check(runStore.load().bad == ["1.51.0"] && runStore.load().suspect == nil, "the verdict written at the next call – never lost to one failed write")
    // The trial again; it starts well, its write fails once – the next call writes it: no false suspect at the next launch.
    var again = runStore.load()
    again.bad = []
    again = again.installed(b51)
    again.current = b50_5
    try runStore.save(again)
    web = make()
    _ = web.launchDirectory()
    try? FileManager.default.removeItem(at: runStore.stateFile)
    try FileManager.default.createDirectory(at: blocker, withIntermediateDirectories: true, attributes: nil)
    _ = web.boot("started", page: "1.51.0")
    try FileManager.default.removeItem(at: runStore.stateFile)
    _ = web.snapshot()
    check(runStore.load().current == b51 && runStore.load().trial == nil, "the start written at the next call")
    check(web.launchDirectory()?.lastPathComponent == "1.51.0" && runStore.load().suspect == nil, "kept – loaded, not a suspect")
    // T4532: a trial whose copy was read too slowly – the app closed on „Spróbuj ponownie”: the next launch tries it again, no suspect.
    var slow = runStore.load()
    slow = slow.installed(RdWebBundle(version: "1.51.1", minNative: "1.50.0"))
    try runStore.write(files, version: "1.51.1")
    try runStore.save(slow)
    web = make()
    check(web.launchDirectory()?.lastPathComponent == "1.51.1", "the new trial loaded")
    _ = web.boot("slow", page: "1.51.0")
    check(runStore.load().trialLaunched, "a slow signal of another page – ignored")
    _ = web.boot("slow", page: "1.51.1")
    check(runStore.load().trial?.version == "1.51.1" && !runStore.load().trialLaunched && runStore.load().excused == 1, "slow – a trial again, counted")
    // T4539: „Spróbuj ponownie” – the page reloaded in the same launch, slow again: counted once per launch.
    _ = web.boot("slow", page: "1.51.1")
    _ = web.boot("slow", page: "1.51.1")
    check(runStore.load().excused == 1, "slow again in the same launch – not counted again")
    web = make()
    check(web.launchDirectory()?.lastPathComponent == "1.51.1" && runStore.load().suspect == nil, "the next launch tries it again – never a suspect for a slow copy")
    // The retry on the same page went well: kept, though its launch note went with the slow signal.
    _ = web.boot("slow", page: "1.51.1")
    _ = web.boot("started", page: "1.51.1")
    check(runStore.load().current?.version == "1.51.1" && runStore.load().trial == nil && runStore.load().excused == 0, "started after a slow try – kept")
    try? FileManager.default.removeItem(at: root)
} catch {
    check(false, "the update at run time: \(error)")
}

do {
    // The built-in web app wins when it is as new (an .ipa updated by AltStore); the older downloads are forgotten.
    var s = RdWebState()
    s.current = b51
    s.previous = b50_5
    var l = s.launch(builtin: "1.51.0", native: "1.51.0", has: all)
    check(l.use == nil && l.state.current == nil && l.state.previous == nil && l.state.kept.isEmpty, "the .ipa as new as the download – the built-in one, the downloads go")
    l = s.launch(builtin: "1.50.0", native: "1.50.0", has: { $0 != "1.51.0" })
    check(l.use == b50_5 && l.state.current == nil, "a folder not whole – forgotten, the previous one")
    // „Aktualizuj automatycznie” off: the built-in one, the downloads kept.
    s.auto = false
    l = s.launch(builtin: "1.50.0", native: "1.50.0", has: all)
    check(l.use == nil && l.state.current == b51, "switch off – the built-in one, the downloads kept")
    // A native part older than the web app needs (a lower .ipa installed): not loaded.
    var n = RdWebState()
    n.current = b52
    l = n.launch(builtin: "1.50.0", native: "1.51.0", has: all)
    check(l.use == nil, "minNative above the native part – never loaded")
}

do {
    // The rules of taking a package: newer than everything here, not bad, the native part new enough, the switch on.
    var s = RdWebState()
    check(s.refusal(b51, builtin: "1.50.0", native: "1.50.0") == nil, "newer – taken")
    check(s.refusal(b51, builtin: "1.51.0", native: "1.51.0") == "old", "the same as the built-in one – not taken")
    check(s.refusal(b52, builtin: "1.50.0", native: "1.51.0") == "native", "minNative above the native part – not taken")
    s.current = b51
    check(s.refusal(b51, builtin: "1.50.0", native: "1.50.0") == "old", "the same as the current one – not taken")
    s.auto = false
    check(s.refusal(RdWebBundle(version: "1.53.0", minNative: "1.50.0"), builtin: "1.50.0", native: "1.50.0") == "off", "the switch off – nothing")
    // At most two downloaded: installing drops the previous one.
    var two = RdWebState()
    two.current = b51
    two.previous = b50_5
    let after = two.installed(RdWebBundle(version: "1.51.1", minNative: "1.50.0"))
    check(after.kept == ["1.51.0", "1.51.1"], "a new trial – the current one and it")
}

print("RdWebTests: \(passed) passed, \(failed) failed")
exit(failed == 0 ? 0 : 1)
