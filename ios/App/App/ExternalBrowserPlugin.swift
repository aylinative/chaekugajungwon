import Capacitor
import UIKit

// 주소를 앱 밖의 사파리 앱에서 연다. 도서관 찾기용 — 이용자가 사파리에 저장한 도서관 로그인을 그대로 쓰게 하려고.
// SFSafariViewController(앱 안 창)는 사파리의 저장 비밀번호·로그인과 따로라서 쓰지 않는다.
// UIApplication.open은 '기본 브라우저'로 넘긴다 — 기본 브라우저를 크롬 등으로 바꾼 사람은 그 브라우저에서 열린다(그쪽 저장 로그인 사용).
// 사이트에서 window.Capacitor.Plugins.ExternalBrowser.open({ url })로 부른다. 플러그인이 없는 옛 앱 빌드에서는 사이트가 부르지 않는다.
@objc(ExternalBrowserPlugin)
public class ExternalBrowserPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ExternalBrowserPlugin"
    public let jsName = "ExternalBrowser"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise)
    ]

    @objc func open(_ call: CAPPluginCall) {
        guard
            let urlString = call.getString("url"),
            let url = URL(string: urlString),
            url.scheme?.lowercased() == "https",
            url.host?.isEmpty == false
        else {
            call.reject("주소가 올바르지 않아요.", "INVALID_ARGUMENT")
            return
        }

        DispatchQueue.main.async {
            UIApplication.shared.open(url, options: [:]) { opened in
                if opened {
                    call.resolve()
                } else {
                    call.reject("사파리에서 열지 못했어요.", "FAILED")
                }
            }
        }
    }
}
