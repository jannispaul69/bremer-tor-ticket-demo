# Bremer Tor Tickets – iOS- und Android-App

Mitarbeiter-App: native Hülle (Capacitor 9) um https://bremer-tor-ticket-demo.vercel.app.
Die App hängt `BremerTorApp` an den User-Agent; der Shop zeigt dann nur Login, Verwaltung, Einlass-Scanner,
Abendkasse, VIP-App und Freigetränk-Scanner (`src/lib/app.ts`, `src/proxy.ts`), ohne Shop-Kopf, -Fuß und Cookie-Hinweis.
Änderungen am Shop sind sofort in der App, ohne neue Installation. App-ID: `de.bremertor.tickets`.

Login in der App: E-Mail eingeben, dann den Code aus der Login-Mail eintippen (der Link würde sich im Browser öffnen).
Dafür muss die Supabase-Vorlage "Magic Link" den Code enthalten: `{{ .Token }}`.

Native Extras: Kamera-Freigabe für Scanner/QR, Foto-Upload, eigenes Icon und Startbild,
Offline-Hinweis ohne Netz. Links zu fremden Seiten (z. B. Zahlung, Instagram) öffnen im Browser.

## Builds

GitHub Actions (`.github/workflows/mobile-apps.yml`) baut bei jeder Änderung unter `mobile/`:

- **Android:** signierte Test-APK als Artefakt `android-apk` (Test-Schlüssel `android/app/test-signing.jks`,
  nur für interne Tests; für den Play Store eigenen Schlüssel über Umgebungsvariablen setzen).
- **iOS:** ohne Apple-Schlüssel nur ein Prüfbuild. Mit diesen Repository-Secrets lädt der Job automatisch zu TestFlight hoch:
  `APPLE_TEAM_ID`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER_ID`, `APPLE_API_KEY_P8` (Inhalt der .p8-Datei).

## iPhone per Kabel (Mac mit Xcode)

```bash
cd mobile
npm ci
npx cap sync ios
npx cap open ios
```

In Xcode: Ziel „App“ > Signing & Capabilities > Team wählen (kostenlose Apple-ID reicht, App läuft dann 7 Tage),
iPhone anschließen, oben als Ziel wählen, ▶ drücken. Auf dem iPhone einmal
Einstellungen > Allgemein > VPN & Geräteverwaltung > Entwickler vertrauen und ggf. den Entwicklermodus einschalten.

## Icon ändern

`assets/icon-only.png` (1024×1024) ersetzen, dann `npm run assets` und `npx cap sync`.

## Andere Shop-Adresse

`server.url` in `capacitor.config.json` anpassen (z. B. später auf die eigene Domain), dann neu bauen.
