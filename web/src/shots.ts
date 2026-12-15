export type ShotMeta = {
  id: number;
  slug: string;
  title: string;
  shortLabel: string;
  defaultPrompt: string;
};

export type ShotResult = {
  status: "idle" | "queued" | "running" | "done" | "error";
  imageUrl?: string;
  error?: string;
  prompt?: string;
  engine?: string;
  director?: string | null;
  model?: string;
  responseId?: string | null;
  referencesUsed?: number;
};

export const FALLBACK_SHOTS: Omit<ShotMeta, "defaultPrompt">[] = [
  { id: 1, slug: "01-left-profile", title: "Lewy bok — pełny profil", shortLabel: "Lewy bok" },
  { id: 2, slug: "02-front", title: "Przód — centralnie na wprost", shortLabel: "Przód" },
  { id: 3, slug: "03-right-profile", title: "Prawy bok — pełny profil", shortLabel: "Prawy bok" },
  { id: 4, slug: "04-rear", title: "Tył — centralnie na wprost", shortLabel: "Tył" },
  { id: 5, slug: "05-front-left-45", title: "Przedni lewy skos 45°", shortLabel: "Skos PL" },
  { id: 6, slug: "06-rear-right-45", title: "Tylny prawy skos 45°", shortLabel: "Skos TP" },
  { id: 7, slug: "07-handlebar-closeup", title: "Zbliżenie kierownicy", shortLabel: "Kierownica" },
  { id: 8, slug: "08-front-tire", title: "Zbliżenie przedniej opony", shortLabel: "Opona przód" },
  { id: 9, slug: "09-rear-tire", title: "Zbliżenie tylnej opony", shortLabel: "Opona tył" },
  { id: 10, slug: "10-front-brakes", title: "Zbliżenie przednich hamulców", shortLabel: "Hamulce przód" },
  { id: 11, slug: "11-rear-brakes", title: "Zbliżenie tylnych hamulców", shortLabel: "Hamulce tył" },
  { id: 12, slug: "12-cockpit", title: "Zbliżenie kokpitu / licznika", shortLabel: "Kokpit" },
];
