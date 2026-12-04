// The app's own native plugin (P-37, D860, D861): the sign-in's token in the iOS keychain (never in the Preferences' plist,
// which goes into iCloud and iTunes backups), an address iOS opens in its own app (mailto: – Mail), the moment the
// app's signature (AltStore's provisioning profile) expires, and the phone's own update of its web app (D833, `RdWebBundles.swift`).
import Foundation
import UIKit
import Security
import Capacitor

/// The bridge with the app's own plugin registered (Capacitor registers only the plugins of packages by itself).
class RdBridgeViewController: CAPBridgeViewController {
    /// The web app this launch loads (D833, `RdWebBundles.swift`): a downloaded and checked one, or the built-in one. Only the folder the
    /// files are read from changes – the page's origin stays `capacitor://localhost`, so its IndexedDB and localStorage stay too.
    override open func instanceDescriptor() -> InstanceDescriptor {
        let descriptor = super.instanceDescriptor()
        if let dir = RdWeb.shared.launchDirectory() {
            descriptor.appLocation = dir
        } else if let builtin = RdWeb.shared.builtinDir {
            // Never Capacitor's own kept path (its `persistServerBasePath`): the update has its own rules of going back.
            descriptor.appLocation = builtin
        }
        return descriptor
    }

    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(RdNativePlugin())
        // Kept on the update's own queue (T4531) – read there when a start fails.
        RdWeb.shared.setReload { [weak self] dir in
            self?.setServerBasePath(path: dir.path)
        }
    }

    override open func viewDidLoad() {
        super.viewDidLoad()
        // The first screen of a trial is waited for only while the app is on the screen (T4515).
        let center = NotificationCenter.default
        _ = center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { _ in RdWeb.shared.foreground(true) }
        _ = center.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { _ in RdWeb.shared.foreground(false) }
        RdWeb.shared.watchTrial(active: UIApplication.shared.applicationState == .active)
    }
}

@objc(RdNativePlugin)
public class RdNativePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RdNativePlugin"
    public let jsName = "RdNative"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "secretGet", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "secretSet", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "secretRemove", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openExternal", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "signing", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "webState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "webCheck", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "webInstall", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "webBoot", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "webSetAuto", returnType: CAPPluginReturnPromise)
    ]

    private let service = "app.regulatedday.ios.secret"

    private func query(_ key: String) -> [String: Any] {
        return [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: key
        ]
    }

    @objc func secretGet(_ call: CAPPluginCall) {
        guard let key = call.getString("key") else {
            call.reject("Must provide a key")
            return
        }
        var q = query(key)
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        let status = SecItemCopyMatching(q as CFDictionary, &item)
        if status == errSecItemNotFound {
            call.resolve([:])
            return
        }
        guard status == errSecSuccess, let data = item as? Data, let value = String(data: data, encoding: .utf8) else {
            call.reject("Keychain read failed (\(status))")
            return
        }
        call.resolve(["value": value])
    }

    @objc func secretSet(_ call: CAPPluginCall) {
        guard let key = call.getString("key"), let value = call.getString("value") else {
            call.reject("Must provide a key and a value")
            return
        }
        let data = Data(value.utf8)
        // This device only, readable once unlocked after a restart (the sync runs while the app goes to the background):
        // never in a backup restored on another device.
        let attributes: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        ]
        var status = SecItemUpdate(query(key) as CFDictionary, attributes as CFDictionary)
        if status == errSecItemNotFound {
            var add = query(key)
            for (k, v) in attributes { add[k] = v }
            status = SecItemAdd(add as CFDictionary, nil)
        }
        if status == errSecSuccess {
            call.resolve()
        } else {
            call.reject("Keychain write failed (\(status))")
        }
    }

    @objc func secretRemove(_ call: CAPPluginCall) {
        guard let key = call.getString("key") else {
            call.reject("Must provide a key")
            return
        }
        let status = SecItemDelete(query(key) as CFDictionary)
        if status == errSecSuccess || status == errSecItemNotFound {
            call.resolve()
        } else {
            call.reject("Keychain removal failed (\(status))")
        }
    }

    @objc func openExternal(_ call: CAPPluginCall) {
        guard let raw = call.getString("url"), let url = URL(string: raw) else {
            call.reject("Must provide an address")
            return
        }
        DispatchQueue.main.async {
            UIApplication.shared.open(url, options: [:]) { opened in
                call.resolve(["opened": opened])
            }
        }
    }

    /// The provisioning profile the app is signed with (AltStore's, 7 days with a free account): its `ExpirationDate`.
    @objc func signing(_ call: CAPPluginCall) {
        guard let expires = profileExpiry() else {
            call.resolve([:])
            return
        }
        call.resolve(["expiresAt": expires.timeIntervalSince1970 * 1000])
    }

    // The phone's own update of its web app (D833, `RdWebBundles.swift`; the web app's side – `src/mobile/webUpdate.ts`). The web app only
    // asks: the address, the key and every check are here.

    @objc func webState(_ call: CAPPluginCall) {
        call.resolve(RdWeb.shared.snapshot())
    }

    @objc func webCheck(_ call: CAPPluginCall) {
        RdWeb.shared.check { result in
            switch result {
            case .success(let m):
                let manifest: [String: Any] = ["version": m.version, "minNative": m.minNative, "size": m.size, "sha256": m.sha256]
                call.resolve(["manifest": manifest])
            case .failure(let failure):
                print("RD_WEB_CHECK_FAILED \(failure.reason) \(failure.detail)")
                call.resolve(["error": failure.reason])
            }
        }
    }

    @objc func webInstall(_ call: CAPPluginCall) {
        guard let version = call.getString("version") else {
            call.reject("Must provide a version")
            return
        }
        RdWeb.shared.install(version) { result in
            switch result {
            case .installed(let v):
                call.resolve(["installed": v])
            case .refused(let why):
                call.resolve(["refused": why])
            case .failed(let failure):
                print("RD_WEB_INSTALL_FAILED \(failure.reason) \(failure.detail)")
                call.resolve(["error": failure.reason])
            }
        }
    }

    @objc func webBoot(_ call: CAPPluginCall) {
        let stage = call.getString("stage") ?? ""
        // The web app that sends it (its index.html's version, T4524): a late signal of a page reloaded away from is ignored.
        call.resolve(["reloading": RdWeb.shared.boot(stage, page: call.getString("page"))])
    }

    @objc func webSetAuto(_ call: CAPPluginCall) {
        if RdWeb.shared.setAuto(call.getBool("on") ?? true) {
            call.resolve()
        } else {
            call.reject("storage")
        }
    }

    private func profileExpiry() -> Date? {
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
              let data = try? Data(contentsOf: url),
              let text = String(data: data, encoding: .isoLatin1),
              let start = text.range(of: "<?xml"),
              let end = text.range(of: "</plist>", options: [], range: start.lowerBound..<text.endIndex) else {
            return nil
        }
        // The profile is a signed message holding a plist: the plist read alone.
        guard let xml = String(text[start.lowerBound..<end.upperBound]).data(using: .isoLatin1),
              let plist = try? PropertyListSerialization.propertyList(from: xml, options: [], format: nil) as? [String: Any],
              let date = plist["ExpirationDate"] as? Date else {
            return nil
        }
        return date
    }
}
