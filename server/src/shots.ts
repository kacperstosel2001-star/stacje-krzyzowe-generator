export type Shot = {
  id: number;
  slug: string;
  title: string;
  shortLabel: string;
  /** Dokładnie jak w udanym prompcie z czatu Gemini + precyzja strony L/P */
  brief: string;
};

/** Blok chroniący przed lustrzanym odbiciem i „dorabianiem” części. */
export const SIDE_LOCK = `ORIENTACJA L/P I CZĘŚCI ASYMETRYCZNE (krytyczne — często psute przy obrocie boków):
- To prawdziwy motocykl 3D: lewy i prawy bok NIE są lustrzanym odbiciem.
- NIE odbijaj lustrzanie całego motocykla przy zmianie kadru z lewego na prawy (i odwrotnie).
- Policz i umieść części TYLKO tak, jak na referencjach — zero zgadywania „typowego” układu.

TARCZE / HAMULCE:
- Liczba tarcz przednich = dokładnie jak na referencjach (1 albo 2). NIGDY nie dorabiaj drugiej tarczy, jeśli na refach jest jedna.
- Liczba zacisków, wężyków i tarcz tylnych = jak na referencjach.
- Przy zbliżeniu hamulców pokaż tylko rzeczywisty układ z refów — bez duplikatów.

NAPĘD / STRONA:
- Łańcuch, zębatka przednia i tylna, napinacz — TYLKO po tej stronie, gdzie są na referencjach. Nie przenoś ich na drugi bok.
- Przy kadrze „lewy bok” widać to, co na lewym boku refów; przy „prawy bok” — to, co na prawym. Nie mieszaj.
- Jeśli łańcuch/zębatka są tylko po prawej, na lewym profilu ich NIE wymyślaj (ew. lekko prześwitują z tyłu wyłącznie jeśli tak jest na refach).

NÓŻKA / PODNÓŻKI / DŹWIGNIE:
- Nóżka boczna (kickstand) — po właściwej stronie jak na referencjach; nie przenoś na drugi bok.
- Podnóżki kierowcy/pasażera, dźwignia zmiany biegów, dźwignia hamulca tylnego — strony jak na refach (zwykle bieg lewy, hamulec tylny prawy — ALE tylko jeśli refy to potwierdzają).
- Wydech / tłumik — strona i kształt jak na referencjach; nie kopiuj na drugi bok.

POSTAWA / PION (krytyczne przy bokach):
- Motocykl ZAWSZE stoi pionowo, prosto — koła i rama w pionie, bez przechylenia w lewo/prawo.
- Nawet jeśli nóżka boczna jest wysunięta: NIE pochylaj motocykla na nóżkę. Ustaw go jak na stojaku studyjnym / pionowo „jak do pomiaru”.
- Lewy bok i prawy bok = ortograficzny profil: linia kół pionowa, kierownica nie „leży” w bok, prześwit równy.
- Zakaz „lean” / przechylenia aukcyjnego — to ma wyglądać jak prosty produktowy profil.

PRZY OBROCIE KAMERY (lewy ↔ prawy, skosy):
- Obracasz TYLKO kamerę wokół tego samego fizycznego motocykla.
- Elementy asymetryczne zostają na swoich miejscach w przestrzeni — zmienia się tylko to, co widać z nowego kąta.
- Błąd: łańcuch/zębatka/nóżka/tarcza po złej stronie, podwojone tarcze albo pochylony bok = nieważne zdjęcie aukcyjne.`;

export const SHOTS: Shot[] = [
  {
    id: 1,
    slug: "01-left-profile",
    title: "Lewy bok — pełny profil",
    shortLabel: "Lewy bok",
    brief:
      "Cały motocykl – LEWY bok, idealny ORTOGONALNY profil. Motocykl stoi PROSTO w pionie (koła pionowe) — NIE pochylony mimo nóżki. Kamera na lewą stronę (nie lustro prawego). Tylko elementy LEWEGO boku z referencji; tarcze w liczbie jak na refach.",
  },
  {
    id: 2,
    slug: "02-front",
    title: "Przód — centralnie na wprost",
    shortLabel: "Przód",
    brief:
      "Cały motocykl – przód, centralnie na wprost, symetria osiowa, moto pionowo prosto. Liczba tarcz/zacisków przednich jak na referencjach (nie dorabiaj drugiej tarczy). Kierownica, manetki L/P i lusterka po właściwych stronach.",
  },
  {
    id: 3,
    slug: "03-right-profile",
    title: "Prawy bok — pełny profil",
    shortLabel: "Prawy bok",
    brief:
      "Cały motocykl – PRAWY bok, idealny ORTOGONALNY profil. Motocykl stoi PROSTO w pionie — NIE pochylony na nóżkę. Obrót kamery wokół tego samego moto, NIE lustro lewego. Łańcuch/zębatka/nóżka/wydech tylko po prawej jak na refach.",
  },
  {
    id: 4,
    slug: "04-rear",
    title: "Tył — centralnie na wprost",
    shortLabel: "Tył",
    brief:
      "Cały motocykl – tył, centralnie na wprost. Zębatka tylna / łańcuch / tłumik po stronach jak na referencjach — bez lustrzanego odwrócenia.",
  },
  {
    id: 5,
    slug: "05-front-left-45",
    title: "Przedni lewy skos 45°",
    shortLabel: "Skos PL",
    brief:
      "Cały motocykl – przedni LEWY skos 45°. Widać przód + lewy bok. Asymetryczne części (nóżka, napęd, tarcze) zostają na swoich prawdziwych stronach z referencji.",
  },
  {
    id: 6,
    slug: "06-rear-right-45",
    title: "Tylny prawy skos 45°",
    shortLabel: "Skos TP",
    brief:
      "Cały motocykl – tylny PRAWY skos 45°. Widać tył + prawy bok. Łańcuch/zębatka/wydech tylko po właściwej stronie jak na refach — nie lustro poprzedniego kadru.",
  },
  {
    id: 7,
    slug: "07-handlebar-closeup",
    title: "Zbliżenie kierownicy",
    shortLabel: "Kierownica",
    brief:
      "Zbliżenie kierownicy – manetki, klamki, przełączniki, lusterka i zegary. Lewa/prawa manetka i bloki przełączników po stronach jak na referencjach (nie zamieniaj stron).",
  },
  {
    id: 8,
    slug: "08-front-tire",
    title: "Zbliżenie przedniej opony",
    shortLabel: "Opona przód",
    brief:
      "Zbliżenie przedniej opony – bieżnik i stan ogumienia. Widoczna tarcza/zacisk: liczba i strona jak na referencjach, bez drugiej wymyślonej tarczy.",
  },
  {
    id: 9,
    slug: "09-rear-tire",
    title: "Zbliżenie tylnej opony",
    shortLabel: "Opona tył",
    brief:
      "Zbliżenie tylnej opony – bieżnik i stan ogumienia. Łańcuch/zębatka/zacisk tylko po stronie z referencji.",
  },
  {
    id: 10,
    slug: "10-front-brakes",
    title: "Zbliżenie przednich hamulców",
    shortLabel: "Hamulce przód",
    brief:
      "Zbliżenie przednich hamulców – dokładnie ten układ z referencji: ile tarcz, ile zacisków, po której stronie. ZAKAZ dorabiania drugiej tarczy, jeśli na refach jest jedna.",
  },
  {
    id: 11,
    slug: "11-rear-brakes",
    title: "Zbliżenie tylnych hamulców",
    shortLabel: "Hamulce tył",
    brief:
      "Zbliżenie tylnych hamulców – tarcza i zacisk jak na referencjach, po właściwej stronie koła. Nie kopiuj układu przedniego hamulca.",
  },
  {
    id: 12,
    slug: "12-cockpit",
    title: "Zbliżenie kokpitu / licznika",
    shortLabel: "Kokpit",
    brief:
      "Zbliżenie całego kokpitu – licznik, wyświetlacz i zegary dokładnie jak na referencjach (kształt, miejsce, przyciski). Nie wymyślaj innego ekranu.",
  },
];

/** Pełny brief jak w czacie Gemini + twardy side-lock. */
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
1. Cały motocykl – lewy bok, idealnie widoczny profil, moto pionowo prosto (bez pochylenia mimo nóżki).
2. Cały motocykl – przód, centralnie na wprost.
3. Cały motocykl – prawy bok, idealnie widoczny profil, moto pionowo prosto (bez pochylenia mimo nóżki).
4. Cały motocykl – tył, centralnie na wprost.
5. Cały motocykl – przedni lewy skos, perspektywa 45 stopni.
6. Cały motocykl – tylny prawy skos, perspektywa 45 stopni.
7. Zbliżenie kierownicy – manetki, klamki, przełączniki, lusterka i zegary.
8. Zbliżenie przedniej opony – bieżnik i stan ogumienia.
9. Zbliżenie tylnej opony – bieżnik i stan ogumienia.
10. Zbliżenie przednich hamulców – tarcza, zacisk i elementy układu hamulcowego (liczba tarcz jak na refach).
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

${SIDE_LOCK}

Każdy kadr ma wyglądać jak prawdziwe zdjęcie wykonane aparatem fotograficznym, a nie render 3D ani ilustracja.
FORMAT: Każdy kadr jako osobne zdjęcie, najlepiej w proporcjach 4:3 lub 3:2. Wszystkie zdjęcia mają mieć identyczny styl, białe tło i spójne oświetlenie.`;

const SIDE_REMINDER = `Przypomnienie: NIE lustro L↔P. Łańcuch/zębatka/nóżka/wydech/tarcze tylko jak na referencjach — bez drugiej wymyślonej tarczy. Przy lewym/prawym boku moto ZAWSZE pionowo prosto (nie pochylaj na nóżkę).`;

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
      return `Teraz zrób wyłącznie kadr ${shot.id}/12: ${shot.brief}

To ma być osobne jedno zdjęcie. Ten sam fizyczny motocykl co w poprzednich kadrach tej rozmowy (obrót kamery, NIE lustrzane odbicie).
${SIDE_REMINDER}
Okleiny/napisy 1:1. Białe tło #FFFFFF, fotoreal, bez tekstu na obrazie.${notes}`;
    }
    return `${AUCTION_SESSION_BRIEF}

Zrób teraz wyłącznie kadr ${shot.id}/12: ${shot.brief}

Jedno osobne zdjęcie (nie generuj jeszcze pozostałych kadrów).
${SIDE_REMINDER}${notes}`;
  }

  if (chained) {
    return `Edytuj poprzednie studio photo w NOWY kąt tego samego moto (obrót kamery, NIE lustro).

Kadr ${shot.id}/12: ${shot.brief}
${SIDE_REMINDER}
Białe tło #FFFFFF, fotoreal, okleiny 1:1. Jedno zdjęcie.${notes}`;
  }

  return `${AUCTION_SESSION_BRIEF}

Zrób teraz wyłącznie kadr ${shot.id}/12: ${shot.brief}
${SIDE_REMINDER}
Jedno zdjęcie.${notes}`;
}

export function buildAstraToolInstruction(shot: Shot, chained: boolean) {
  if (chained) {
    return `Wywołaj tool image_generation i zrób TYLKO kadr ${shot.id}/12 (${shot.title}). Obrót kamery wokół tego samego moto — NIE lustro. Strony łańcucha/zębatki/nóżki/tarcz jak na referencjach. Białe tło. Jedno JPEG.`;
  }
  return `Wywołaj tool image_generation i zrób TYLKO kadr ${shot.id}/12 (${shot.title}) dokładnie z referencji. Okleiny 1:1, strony L/P i liczba tarcz jak na refach. Białe tło. Jedno JPEG.`;
}
