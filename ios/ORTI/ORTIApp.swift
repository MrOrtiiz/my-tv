// O.R.T.I. som riktig iPhone-app: ett skal kring My TV på webben (webb/mobil.html).
// Allt innehåll kommer från grenen webb, så en ändring i webb/ syns i appen vid nästa start, utan ny byggning.
// Bara skalet (mikrofon, plats, länkar till andra appar, ljud) ligger här. Se ios/README.md.

import SwiftUI
import AVFoundation

@main
struct ORTIApp: App {
    init() {
        // Musiken i andra appar (Spotify) fortsätter spela, och IPTV hörs även när ljudet är avstängt på sidan.
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: [.mixWithOthers])
    }

    var body: some Scene {
        WindowGroup {
            ORTIView()
                .ignoresSafeArea()
                .background(Color("Bakgrund"))
                .preferredColorScheme(.dark)
                .statusBarHidden(false)
        }
    }
}
