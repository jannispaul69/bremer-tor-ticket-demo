import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** shadcn/ui-Helfer: Klassen zusammenführen, doppelte Tailwind-Klassen auflösen. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
