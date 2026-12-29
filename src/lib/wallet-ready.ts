import "server-only";

// Nur die Prüfung, ob die Zugänge gesetzt sind (ohne die Wallet-Bibliothek, damit Mails und Seiten sie günstig abfragen können).
// Fehlt ein Zugang, blendet der Shop den jeweiligen Knopf und den Hinweis in den Mails aus.

export const appleReady = () =>
  !!(process.env.APPLE_WALLET_PASS_TYPE_ID && process.env.APPLE_WALLET_TEAM_ID && process.env.APPLE_WALLET_CERT && process.env.APPLE_WALLET_KEY && process.env.APPLE_WALLET_WWDR);

export function googleAccount(): { client_email: string; private_key: string } | null {
  const raw = process.env.GOOGLE_WALLET_SERVICE_ACCOUNT?.trim();
  if (!raw || !process.env.GOOGLE_WALLET_ISSUER_ID) return null;
  try {
    const a = JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8"));
    return a?.client_email && a?.private_key ? a : null;
  } catch { return null; }
}
export const googleReady = () => !!googleAccount();

/** Für Mailtexte: „Apple Wallet“, „Google Wallet“, beide mit „oder“, oder leer, wenn noch kein Zugang da ist. */
export const walletNamesHtml = () =>
  [appleReady() && "<b>Apple Wallet</b>", googleReady() && "<b>Google Wallet</b>"].filter(Boolean).join(" oder ");
