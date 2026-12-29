import { Wallet } from "lucide-react";
import { walletHref } from "@/lib/wallet";
import { appleReady, googleReady } from "@/lib/wallet-ready";

/** „Zu Apple Wallet“ / „In Google Wallet“ unter einem Ticket. Ein Knopf erscheint erst, wenn der Zugang dafür gesetzt ist. */
export function WalletButtons({ ticketNo, orderId, token }: { ticketNo: string; orderId: string; token: string }) {
  const apple = appleReady(), google = googleReady();
  if (!apple && !google) return null;
  return (
    <div className="wl-btns noprint">
      {apple && <a className="wl-btn" href={walletHref("apple", ticketNo, orderId, token)} rel="nofollow">
        <Wallet size={16} strokeWidth={2} /><span><small>Hinzufügen zu</small>Apple Wallet</span>
      </a>}
      {google && <a className="wl-btn" href={walletHref("google", ticketNo, orderId, token)} rel="nofollow">
        <Wallet size={16} strokeWidth={2} /><span><small>Speichern in</small>Google Wallet</span>
      </a>}
    </div>
  );
}
