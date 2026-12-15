export type Shot = {
  id: number;
  slug: string;
  title: string;
  shortLabel: string;
  /** Krótki opis kadru — jak w udanym prompcie użytkownika z czatu Gemini */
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

/** Krótki brief jak w czacie Gemini — bez angielskich „locków”. */
export const AUCTION_SESSION_BRIEF = `Na podstawie załączonych zdjęć motocykla stwórz profesjonalną sesję fotograficzną przeznaczoną do aukcji sprzedażowej.

CEL: realistyczne zdjęcia produktowe TEGO SAMEGO motocykla z różnych perspektyw i detali.

TŁO I STYL:
- Czyste, jednolite białe tło (#FFFFFF).
- Jasne, profesjonalne oświetlenie studyjne.
- Naturalny, delikatny cień pod motocyklem.
- Fotorealistyczna jakość aparatem — nie render 3D ani ilustracja.
- Bez dodatkowych przedmiotów, dekoracji, napisów i znaków wodnych.

NAJWAŻNIEJSZE ZASADY:
- Zachowaj dokładnie ten sam motocykl co na zdjęciach referencyjnych.
- Nie zmieniaj marki, modelu, koloru, malowania, kształtu, proporcji ani wyposażenia.
- Nie dodawaj ani nie usuwaj żadnych elementów.
- Zachowaj oryginalne felgi, opony, kierownicę, lusterka, lampy i wydech.
- Nie wymyślaj detali, których nie widać na zdjęciach.
- Nie poprawiaj ani nie maskuj uszkodzeń.
- Okleiny, wzory, napisy i rozmieszczenie części (np. wyświetlacz) dopasuj mega dokładnie 1:1.

FORMAT: jedno osobne zdjęcie, proporcje ~3:2, ten sam styl i białe tło.`;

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
    if (chained) {
      return `Teraz wygeneruj TYLKO kadr ${shot.id}/12: ${shot.brief}

Ten sam motocykl i te same okleiny/napisy 1:1 jak w poprzednich kadrach tej rozmowy.
Jedno zdjęcie, białe tło #FFFFFF, fotoreal, bez tekstu na obrazie.${notes}`;
    }
    return `${AUCTION_SESSION_BRIEF}

Wygeneruj TYLKO kadr ${shot.id}/12: ${shot.brief}

Jedno osobne zdjęcie. Dokładnie dopasuj okleiny i rozmieszczenie części.${notes}`;
  }

  // Astra / Direct — też krótko po polsku (ten sam brief, bez ściany EN)
  if (chained) {
    return `Edytuj poprzednie studio photo w NOWY kąt tego samego moto.

Kadr ${shot.id}/12: ${shot.brief}
Białe tło #FFFFFF, fotoreal, okleiny 1:1, bez wymyślania detali. Jedno zdjęcie.${notes}`;
  }

  return `${AUCTION_SESSION_BRIEF}

Wygeneruj TYLKO kadr ${shot.id}/12: ${shot.brief}
Jedno zdjęcie.${notes}`;
}

export function buildAstraToolInstruction(shot: Shot, chained: boolean) {
  if (chained) {
    return `Wywołaj tool image_generation i zrób TYLKO kadr ${shot.id}/12 (${shot.title}). Ten sam motocykl i okleiny. Białe tło. Jedno JPEG.`;
  }
  return `Wywołaj tool image_generation i zrób TYLKO kadr ${shot.id}/12 (${shot.title}) dokładnie z referencji. Okleiny 1:1. Białe tło. Jedno JPEG.`;
}
