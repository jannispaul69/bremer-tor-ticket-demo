import Link from "next/link";
export default function Invalid() {
  return (
    <div className="card pad stack" style={{ maxWidth: 520, margin: "40px auto" }}>
      <h1>Link ungültig</h1>
      <p className="muted">Dieses Freigetränk gibt es nicht. Bitte prüfe den Link aus deiner Mail.</p>
      <Link href="/" className="btn" style={{ alignSelf: "flex-start" }}>Zu den Veranstaltungen</Link>
    </div>
  );
}
