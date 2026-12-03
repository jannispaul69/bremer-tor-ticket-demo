import { Wallet } from "lucide-react";
import { walletHref } from "@/lib/wallet";

/** „Zu Apple Wallet“ / „In Google Wallet“ unter einem Ticket. iPhone-Nutzer sehen Apple zuerst, alle anderen Google (per CSS-Reihenfolge egal: beide sichtbar). */
export function WalletButtons({ ticketNo, orderId, token }: { ticketNo: string; orderId: string; token: string }) {
  return (
    <div className="wl-btns noprint">
      <a className="wl-btn" href={walletHref("apple", ticketNo, orderId, token)} rel="nofollow">
        <Wallet size={16} strokeWidth={2} /><span><small>Hinzufügen zu</small>Apple Wallet</span>
      </a>
      <a className="wl-btn" href={walletHref("google", ticketNo, orderId, token)} rel="nofollow">
        <Wallet size={16} strokeWidth={2} /><span><small>Speichern in</small>Google Wallet</span>
      </a>
    </div>
  );
}
