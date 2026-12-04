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
check(evil.count >= 15, "the zips that break the rules are there")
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
for name in ["index.html", "assets/index-AbC.js", ".well-known/x", "a/b/żółć.txt"] {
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

    // A trial launched before whose start never came: bad, the last good one; never taken again.
    l = l.state.launch(builtin: "1.50.0", native: "1.50.0", has: all)
    check(l.use == b50_5, "no start reported – the next launch goes back to the last good one")
    check(l.state.bad == ["1.51.0"] && l.state.failed == "1.51.0" && l.state.trial == nil, "the trial is bad, said once")
    check(l.state.refusal(b51, builtin: "1.50.0", native: "1.50.0") == "bad", "a bad version is never taken again")
    let next = l.state.launch(builtin: "1.50.0", native: "1.50.0", has: all)
    check(next.state.failed == nil, "said once only")

    // A failed start reported in the session: bad, the way back now.
    var t = RdWebState().installed(b51)
    let tl = t.launch(builtin: "1.50.0", native: "1.50.0", has: all)
    t = tl.state
    let gaveUp = t.failedStart(b51)
    check(gaveUp?.bad == ["1.51.0"] && gaveUp?.fallback(native: "1.50.0") == nil, "failed: bad, back to the built-in one")
    check(t.failedStart(nil) == nil, "the built-in web app failing changes nothing")
    check(RdWebState().failedStart(b51) == nil, "no trial – nothing given up")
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
