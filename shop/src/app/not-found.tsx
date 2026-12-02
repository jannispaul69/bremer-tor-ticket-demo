import Link from "next/link";
export default function NotFound() {
  return <div className="card pad stack" style={{ maxWidth: 480 }}><h2>Seite nicht gefunden</h2><Link className="btn pri" href="/" style={{ alignSelf: "flex-start" }}>Zu den Veranstaltungen</Link></div>;
}
