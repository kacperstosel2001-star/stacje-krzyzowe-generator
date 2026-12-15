export type Shot = {
  id: number;
  slug: string;
  title: string;
  shortLabel: string;
  /** Dokładnie jak w udanym prompcie z czatu Gemini */
  brief: string;
};

export const SHOTS: Shot[] = [
  {
    id: 1,
    slug: "01-left-profile",
    title: "Lewy bok — pełny profil",
    shortLabel: "Lewy bok",
    brief: "Cały motocykl – lewy bok, idealnie widoczny profil.",
  },
  {
    id: 2,
    slug: "02-front",
    title: "Przód — centralnie na wprost",
    shortLabel: "Przód",
    brief: "Cały motocykl – przód, centralnie na wprost.",
  },
  {
    id: 3,
    slug: "03-right-profile",
    title: "Prawy bok — pełny profil",
    shortLabel: "Prawy bok",
    brief: "Cały motocykl – prawy bok, idealnie widoczny profil.",
  },
  {
    id: 4,
    slug: "04-rear",
    title: "Tył — centralnie na wprost",
    shortLabel: "Tył",
    brief: "Cały motocykl – tył, centralnie na wprost.",
  },
  {
    id: 5,
    slug: "05-front-left-45",
    title: "Przedni lewy skos 45°",
    shortLabel: "Skos PL",
    brief: "Cały motocykl – przedni lewy skos, perspektywa 45 stopni.",
  },
  {
    id: 6,
    slug: "06-rear-right-45",
    title: "Tylny prawy skos 45°",
    shortLabel: "Skos TP",
    brief: "Cały motocykl – tylny prawy skos, perspektywa 45 stopni.",
  },
  {
    id: 7,
    slug: "07-handlebar-closeup",
    title: "Zbliżenie kierownicy",
    shortLabel: "Kierownica",
    brief:
      "Zbliżenie kierownicy – manetki, klamki, przełączniki, lusterka i zegary.",
  },
  {
    id: 8,
    slug: "08-front-tire",
    title: "Zbliżenie przedniej opony",
    shortLabel: "Opona przód",
    brief: "Zbliżenie przedniej opony – bieżnik i stan ogumienia.",
  },
  {
    id: 9,
    slug: "09-rear-tire",
    title: "Zbliżenie tylnej opony",
    shortLabel: "Opona tył",
    brief: "Zbliżenie tylnej opony – bieżnik i stan ogumienia.",
  },
  {
    id: 10,
    slug: "10-front-brakes",
    title: "Zbliżenie przednich hamulców",
    shortLabel: "Hamulce przód",
    brief:
      "Zbliżenie przednich hamulców – tarcza, zacisk i elementy układu hamulcowego.",
  },
  {
    id: 11,
    slug: "11-rear-brakes",
    title: "Zbliżenie tylnych hamulców",
    shortLabel: "Hamulce tył",
    brief: "Zbliżenie tylnych hamulców – tarcza i zacisk.",
  },
  {
    id: 12,
    slug: "12-cockpit",
    title: "Zbliżenie kokpitu / licznika",
    shortLabel: "Kokpit",
    brief: "Zbliżenie całego kokpitu – licznik, wyświetlacz i zegary.",
  },
];

/** Pełny brief jak w czacie Gemini (dokładny wzorzec użytkownika). */
export const AUCTION_SESSION_BRIEF = `Na podstawie załączonych zdjęć motocykla stwórz profesjonalną sesję fotograficzną przeznaczoną do aukcji sprzedażowej.

CEL: Wygeneruj zestaw realistycznych zdjęć produktowych tego samego motocykla, przedstawiających go z różnych perspektyw oraz pokazujących najważniejsze detale.

TŁO I STYL:
- Czyste, jednolite białe tło (#FFFFFF).
- Jasne, profesjonalne oświetlenie studyjne.
- Naturalny, delikatny cień pod motocyklem.
- Fotorealistyczna jakość, jak w profesjonalnym studiu fotograficznym.
- Motocykl ma być wyraźny, ostry i dobrze oświetlony.
- Bez dodatkowych przedmiotów, dekoracji, napisów i znaków wodnych.

WYKONAJ NASTĘPUJĄCE KADRY:
1. Cały motocykl – lewy bok, idealnie widoczny profil.
2. Cały motocykl – przód, centralnie na wprost.
3. Cały motocykl – prawy bok, idealnie widoczny profil.
4. Cały motocykl – tył, centralnie na wprost.
5. Cały motocykl – przedni lewy skos, perspektywa 45 stopni.
6. Cały motocykl – tylny prawy skos, perspektywa 45 stopni.
7. Zbliżenie kierownicy – manetki, klamki, przełączniki, lusterka i zegary.
8. Zbliżenie przedniej opony – bieżnik i stan ogumienia.
9. Zbliżenie tylnej opony – bieżnik i stan ogumienia.
10. Zbliżenie przednich hamulców – tarcza, zacisk i elementy układu hamulcowego.
11. Zbliżenie tylnych hamulców – tarcza i zacisk.
12. Zbliżenie całego kokpitu – licznik, wyświetlacz i zegary.

NAJWAŻNIEJSZE ZASADY:
- Zachowaj dokładnie ten sam motocykl co na zdjęciach referencyjnych.
- Nie zmieniaj marki, modelu, koloru, malowania, kształtu, proporcji ani wyposażenia.
- Nie dodawaj ani nie usuwaj żadnych elementów.
- Zachowaj oryginalne felgi, opony, kierownicę, lusterka, lampy i wydech.
- Nie wymyślaj detali, których nie widać na zdjęciach.
- Nie poprawiaj ani nie maskuj uszkodzeń.
- Nie zmieniaj konstrukcji motocykla.
- Dokładnie dopasuj okleiny, wzory, napisy i rozmieszczenie części (np. wyświetlacz) — mega dokładnie 1:1.

Każdy kadr ma wyglądać jak prawdziwe zdjęcie wykonane aparatem fotograficznym, a nie render 3D ani ilustracja.
FORMAT: Każdy kadr jako osobne zdjęcie, najlepiej w proporcjach 4:3 lub 3:2. Wszystkie zdjęcia mają mieć identyczny styl, białe tło i spójne oświetlenie.`;

export function buildShotPrompt(
  shot: Shot,
  extraNotes = "",
  chained = false,
  engine: "gemini" | "astra" | "direct" = "gemini"
) {
  const notes = extraNotes.trim()
    ? `\n\nDODATKOWO OD UŻYTKOWNIKA:\n${extraNotes.trim()}`
    : "";

  if (engine === "gemini") {
    // Jak w czacie: najpierw cały brief sesji, potem „zrób tylko ten kadr”.
    if (chained) {
      return `Teraz zrób wyłącznie kadr ${shot.id}/12: ${shot.brief}

To ma być osobne jedno zdjęcie. Ten sam motocykl i te same okleiny/napisy 1:1 jak w poprzednich kadrach tej rozmowy. Białe tło #FFFFFF, fotoreal, bez tekstu na obrazie.${notes}`;
    }
    return `${AUCTION_SESSION_BRIEF}

Zrób teraz wyłącznie kadr ${shot.id}/12: ${shot.brief}

Jedno osobne zdjęcie (nie generuj jeszcze pozostałych kadrów). Dokładnie dopasuj okleiny i rozmieszczenie części.${notes}`;
  }

  if (chained) {
    return `Edytuj poprzednie studio photo w NOWY kąt tego samego moto.

Kadr ${shot.id}/12: ${shot.brief}
Białe tło #FFFFFF, fotoreal, okleiny 1:1. Jedno zdjęcie.${notes}`;
  }

  return `${AUCTION_SESSION_BRIEF}

Zrób teraz wyłącznie kadr ${shot.id}/12: ${shot.brief}
Jedno zdjęcie.${notes}`;
}

export function buildAstraToolInstruction(shot: Shot, chained: boolean) {
  if (chained) {
    return `Wywołaj tool image_generation i zrób TYLKO kadr ${shot.id}/12 (${shot.title}). Ten sam motocykl i okleiny. Białe tło. Jedno JPEG.`;
  }
  return `Wywołaj tool image_generation i zrób TYLKO kadr ${shot.id}/12 (${shot.title}) dokładnie z referencji. Okleiny 1:1. Białe tło. Jedno JPEG.`;
}
