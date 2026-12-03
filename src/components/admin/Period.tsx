import Link from "next/link";

export const PERIODS: [string, string, number][] = [["7", "7 Tage", 7], ["30", "30 Tage", 30], ["90", "90 Tage", 90], ["365", "12 Monate", 365]];

export function periodRange(z?: string) {
  const days = PERIODS.find((p) => p[0] === z)?.[2] ?? 30;
  const to = new Date(Date.now() + 60_000);
  const from = new Date(to.getTime() - days * 864e5);
  return { from: from.toISOString(), to: to.toISOString(), days, key: String(days) };
}

export function PeriodFilter({ path, current, bereich }: { path: string; current: string; bereich?: string }) {
  return (
    <div className="filters scroll">
      {PERIODS.map(([k, label]) => (
        <Link key={k} href={`${path}?zeitraum=${k}${bereich ? `&bereich=${bereich}` : ""}`} className={current === k ? "on" : ""}>{label}</Link>
      ))}
    </div>
  );
}
