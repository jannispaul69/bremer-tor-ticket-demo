/** Titel wie „Donnerstag (un)plugged | YearsLater“: der Teil nach „|“ steht als eigene, feinere Zeile darunter. */
export function EventTitle({ title }: { title: string }) {
  const i = title.indexOf("|");
  if (i < 1) return <>{title}</>;
  const main = title.slice(0, i).trim(), rest = title.slice(i + 1).trim();
  if (!rest) return <>{main}</>;
  return <>{main}<span className="title-act">{rest}</span></>;
}
