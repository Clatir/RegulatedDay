// The app's own native plugin (P-37, D860, D861): the sign-in's token in the iOS keychain (never in the Preferences' plist,
// which goes into iCloud and iTunes backups), an address iOS opens in its own app (mailto: – Mail), and the moment the
// app's signature (AltStore's provisioning profile) expires.
import Foundation
import UIKit
import Security
import Capacitor

/// The bridge with the app's own plugin registered (Capacitor registers only the plugins of packages by itself).
class RdBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(RdNativePlugin())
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
        CAPPluginMethod(name: "signing", returnType: CAPPluginReturnPromise)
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
