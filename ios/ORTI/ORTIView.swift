// Webbvyn i appen: My TV:s mobilvy (webb/mobil.html på grenen webb) i en WKWebView, i helskärm.

import SwiftUI
import WebKit

enum ORTI {
    /// Samma adress som genvägen på hemskärmen. pin.js hämtar alltid grenens senaste commit.
    static let start = URL(string: "https://raw.githack.com/MrOrtiiz/my-tv/webb/webb/mobil.html")!
    /// Sidor som visas inne i appen. Allt annat (Hemmalistan, Kartor, claude.ai …) öppnas i rätt app eller i Safari.
    static let hemma: Set<String> = ["raw.githack.com", "rawcdn.githack.com", "cdn.jsdelivr.net"]
    /// Inloggningar som ska ske inne i appen, så att svaret kommer tillbaka hit (Spotify, med Apple-ID).
    static let inloggning: Set<String> = ["accounts.spotify.com", "challenge.spotify.com", "appleid.apple.com"]
    // hemma + inloggning ska stå i WKAppBoundDomains i Info.plist (högst 10). Bara de domänerna får sidan visa i appen,
    // och det är det som gör att sw.js (offlinestarten) och app-skripten fungerar i en app-webbvy.
    /// Laddas om när appen öppnas efter så här lång tid i bakgrunden, så att senaste versionen visas.
    static let laddaOmEfter: TimeInterval = 4 * 3600
    static let version = (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String) ?? "1.0"
}

struct ORTIView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> WebbController { WebbController() }
    func updateUIViewController(_ controller: WebbController, context: Context) {}
}

/// Skickar sidans meddelanden vidare utan att hålla kvar controllern (WKUserContentController håller sina mottagare).
private final class Mottagare: NSObject, WKScriptMessageHandler {
    weak var mal: WKScriptMessageHandler?
    init(_ mal: WKScriptMessageHandler) { self.mal = mal }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        mal?.userContentController(c, didReceive: m)
    }
}

final class WebbController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, WKScriptMessageHandler {
    private var webView: WKWebView!
    private let felvy = UIStackView()
    private var senastExternt: (url: URL, tid: Date)?
    private var bakgrundSedan: Date?
    /// IPTV eller en film spelar (AppSkript). Då laddas sidan inte om när appen kommer tillbaka.
    private var spelarLjud = false
    private var nedladdningar: [WKDownload: URL] = [:]
    /// Skärmlås som sidan håller (navigator.wakeLock i AppSkript). Skärmen hålls tänd så länge något finns här.
    private var vakna: Set<String> = [] { didSet { UIApplication.shared.isIdleTimerDisabled = !vakna.isEmpty } }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        let bakgrund = UIColor(named: "Bakgrund") ?? .black
        view.backgroundColor = bakgrund

        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.allowsPictureInPictureMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []   // introt och IPTV startar utan extra tryck
        config.websiteDataStore = .default()                     // valvet, inloggningar och inställningar sparas
        config.limitsNavigationsToAppBoundDomains = true         // sw.js (start utan nät) och app-skripten
        // Sidorna ser att de körs i appen (window.ORTI_APP), t.ex. för att senare rapportera telefonen till Home Assistant.
        // Safari-ordet i namnet gör att tjänster (Spotify) behandlar appen som Safari.
        config.applicationNameForUserAgent = "Mobile/15E148 Safari/604.1 ORTIApp/\(ORTI.version)"
        config.userContentController.addUserScript(
            WKUserScript(source: AppSkript.kalla(version: ORTI.version), injectionTime: .atDocumentStart, forMainFrameOnly: false))
        config.userContentController.add(Mottagare(self), name: "orti")

        webView = WKWebView(frame: view.bounds, configuration: config)
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.isOpaque = false
        webView.backgroundColor = bakgrund
        webView.scrollView.backgroundColor = bakgrund
        webView.scrollView.contentInsetAdjustmentBehavior = .never   // sidan sköter själv kanterna (viewport-fit=cover)
        webView.allowsBackForwardNavigationGestures = false          // svep används av sidan
        webView.isInspectable = true                                 // felsök från Safari på Macen (Utvecklare-menyn)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        view.addSubview(webView)

        byggFelvy()
        webView.load(URLRequest(url: ORTI.start))

        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(tillBakgrund), name: UIApplication.didEnterBackgroundNotification, object: nil)
        nc.addObserver(self, selector: #selector(tillForgrund), name: UIApplication.willEnterForegroundNotification, object: nil)
    }

    // MARK: Bakgrund och förgrund

    @objc private func tillBakgrund() { bakgrundSedan = Date() }

    @objc private func tillForgrund() {
        if let sedan = bakgrundSedan, !spelarLjud, Date().timeIntervalSince(sedan) > ORTI.laddaOmEfter { laddaOm() }
        bakgrundSedan = nil
    }

    @objc private func laddaOm() {
        felvy.isHidden = true
        if webView.url == nil { webView.load(URLRequest(url: ORTI.start)) } else { webView.reload() }
    }

    // MARK: Felvyn (ingen kontakt)

    private func byggFelvy() {
        let titel = UILabel()
        titel.text = "O.R.T.I. når inte nätet"
        titel.font = .systemFont(ofSize: 20, weight: .semibold)
        titel.textColor = .white
        let text = UILabel()
        text.text = "Kontrollera wifi eller mobildata och försök igen."
        text.font = .systemFont(ofSize: 15)
        text.textColor = UIColor(white: 1, alpha: 0.7)
        text.numberOfLines = 0
        text.textAlignment = .center
        var knappStil = UIButton.Configuration.filled()
        knappStil.title = "Försök igen"
        knappStil.cornerStyle = .capsule
        let knapp = UIButton(configuration: knappStil)
        knapp.addTarget(self, action: #selector(laddaOm), for: .touchUpInside)

        let delar: [UIView] = [titel, text, knapp]
        delar.forEach { felvy.addArrangedSubview($0) }
        felvy.axis = .vertical
        felvy.alignment = .center
        felvy.spacing = 14
        felvy.isHidden = true
        felvy.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(felvy)
        NSLayoutConstraint.activate([
            felvy.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            felvy.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            felvy.widthAnchor.constraint(lessThanOrEqualTo: view.widthAnchor, constant: -48),
        ])
    }

    private func visaFel(_ error: Error) {
        let ns = error as NSError
        if ns.code == NSURLErrorCancelled || ns.code == 102 { return }   // avbruten laddning eller sida som öppnats externt
        // En sida utanför appens domäner (t.ex. en inloggning som går vidare till en annan sajt): öppna den i Safari.
        if ns.domain == WKError.errorDomain, ns.code == WKError.Code.navigationAppBoundDomain.rawValue {
            if let url = ns.userInfo[NSURLErrorFailingURLErrorKey] as? URL { oppnaExternt(url) }
            return
        }
        felvy.isHidden = false
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { visaFel(error) }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { visaFel(error) }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { felvy.isHidden = true }
    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        vakna.removeAll()
        spelarLjud = false
    }

    // MARK: Meddelanden från sidan (AppSkript)

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let d = message.body as? [String: Any], let typ = d["typ"] as? String else { return }
        switch typ {
        case "ljud":
            spelarLjud = (d["pa"] as? Bool) == true
        case "vaken":
            guard let id = d["id"] as? String else { return }
            if (d["pa"] as? Bool) == true { vakna.insert(id) } else { vakna.remove(id) }
        default:
            break
        }
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { laddaOm() }

    // MARK: Länkar: inne i appen eller i en annan app

    private func visasHar(_ url: URL) -> Bool {
        guard let host = url.host?.lowercased() else { return true }
        return ORTI.hemma.contains(host) || ORTI.inloggning.contains(host)
    }

    private func oppnaExternt(_ url: URL) {
        // window.open följt av location.href till samma adress ska bara öppna en gång.
        if let s = senastExternt, s.url == url, Date().timeIntervalSince(s.tid) < 2 { return }
        senastExternt = (url, Date())
        UIApplication.shared.open(url)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.shouldPerformDownload { decisionHandler(.download); return }
        guard let url = action.request.url, let scheme = url.scheme?.lowercased() else { decisionHandler(.cancel); return }
        if ["about", "blob", "data", "javascript"].contains(scheme) { decisionHandler(.allow); return }
        if scheme != "http" && scheme != "https" {
            // calshow:, ms-outlook:, x-apple-reminderkit:, spotify:, tel:, mailto: … öppnar sin app.
            oppnaExternt(url); decisionHandler(.cancel); return
        }
        // Ramar inne i sidan (flikarna, YouTube) laddas alltid här.
        if action.targetFrame?.isMainFrame == false { decisionHandler(.allow); return }
        if visasHar(url) { decisionHandler(.allow) } else { oppnaExternt(url); decisionHandler(.cancel) }
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(response.canShowMIMEType ? .allow : .download)
    }

    // window.open(…, '_blank')
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url {
            if visasHar(url) { webView.load(action.request) } else { oppnaExternt(url) }
        }
        return nil
    }

    // MARK: Mikrofon (Hej ORTI, musiken) och kamera

    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(ORTI.hemma.contains(origin.host.lowercased()) ? .grant : .prompt)
    }

    // MARK: alert, confirm och prompt (annars gör de ingenting i en app)

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        visa(a, annars: completionHandler)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Avbryt", style: .cancel) { _ in completionHandler(false) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        visa(a) { completionHandler(false) }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let a = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
        a.addTextField { $0.text = defaultText }
        a.addAction(UIAlertAction(title: "Avbryt", style: .cancel) { _ in completionHandler(nil) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { [weak a] _ in completionHandler(a?.textFields?.first?.text) })
        visa(a) { completionHandler(nil) }
    }

    private func visa(_ vc: UIViewController, annars: () -> Void) {
        guard presentedViewController == nil else { annars(); return }
        present(vc, animated: true)
    }

    // MARK: Nedladdningar (t.ex. budgetens export) → Dela-arket

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
                  completionHandler: @escaping (URL?) -> Void) {
        let mapp = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try? FileManager.default.createDirectory(at: mapp, withIntermediateDirectories: true)
        let fil = mapp.appendingPathComponent(suggestedFilename.isEmpty ? "fil" : suggestedFilename)
        nedladdningar[download] = fil
        completionHandler(fil)
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let fil = nedladdningar.removeValue(forKey: download) else { return }
        let dela = UIActivityViewController(activityItems: [fil], applicationActivities: nil)
        dela.popoverPresentationController?.sourceView = view
        dela.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        present(dela, animated: true)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        nedladdningar.removeValue(forKey: download)
    }
}
