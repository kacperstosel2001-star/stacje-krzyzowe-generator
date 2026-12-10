export type Station = {
  id: number;
  title: string;
  latin?: string;
  scene: string;
};

export const STATIONS: Station[] = [
  {
    id: 1,
    title: "Jezus na śmierć skazany",
    latin: "Iesus condemnatur",
    scene:
      "Pontius Pilate seated on a stone judgment seat before a restless crowd, sentencing Jesus who stands bound and silent, Roman guards nearby, tense courtroom atmosphere on Golgotha’s approach.",
  },
  {
    id: 2,
    title: "Jezus bierze krzyż na swoje ramiona",
    latin: "Iesus crucem baiulat",
    scene:
      "Jesus accepting a heavy rough-hewn wooden cross onto His shoulders, soldiers pressing Him forward, dusty path beginning the climb, solemn resolve in His face.",
  },
  {
    id: 3,
    title: "Jezus upada po raz pierwszy",
    latin: "Iesus cadit primum",
    scene:
      "Jesus collapsing under the weight of the cross for the first time, knees striking the rocky ground, cross tilting, soldiers gesturing harshly, dust rising.",
  },
  {
    id: 4,
    title: "Jezus spotyka swoją Matkę",
    latin: "Iesus Matrem occurrít",
    scene:
      "A heartbreaking encounter: Jesus bearing the cross meets His Mother Mary in a black veil; their eyes lock in silent grief while the procession pauses around them.",
  },
  {
    id: 5,
    title: "Szymon Cyrenejczyk pomaga nieść krzyż",
    latin: "Simon Cyrenaeus adiuvat",
    scene:
      "Simon of Cyrene forced by soldiers to help carry the cross alongside Jesus, both men straining under the timber on a steep rocky road.",
  },
  {
    id: 6,
    title: "Święta Weronika ociera twarz Jezusowi",
    latin: "Veronica faciem abstergit",
    scene:
      "Saint Veronica gently pressing a linen cloth to the bloodied face of Jesus; His imprint beginning to form on the veil, intimate moment amid the harsh crowd.",
  },
  {
    id: 7,
    title: "Jezus upada po raz drugi",
    latin: "Iesus cadit iterum",
    scene:
      "Jesus falling a second time beneath the cross, exhausted, palms on stone, Roman escort looming, storm-dark sky gathering overhead.",
  },
  {
    id: 8,
    title: "Jezus pociesza płaczące niewiasty",
    latin: "Iesus mulieres consolatur",
    scene:
      "Jesus turning toward weeping women of Jerusalem, speaking with quiet dignity while still carrying the cross, their faces wet with tears.",
  },
  {
    id: 9,
    title: "Jezus upada po raz trzeci",
    latin: "Iesus cadit tertio",
    scene:
      "Jesus’ third and most crushing fall near Golgotha’s crest, body nearly broken, cross across His back, soldiers ready to drag Him onward.",
  },
  {
    id: 10,
    title: "Jezus z szat obnażony",
    latin: "Iesus vestibus exuitur",
    scene:
      "At the place of execution, soldiers stripping Jesus of His garments; He stands vulnerable on bare rock before the prepared cross, wind lifting cloth.",
  },
  {
    id: 11,
    title: "Jezus na krzyż przybity",
    latin: "Iesus cruci affigitur",
    scene:
      "Jesus being nailed to the outstretched wooden cross lying on the ground, hammers raised, raw wood and iron nails, unbearable tension and reverence.",
  },
  {
    id: 12,
    title: "Jezus umiera na krzyżu",
    latin: "Iesus in cruce moritur",
    scene:
      "Christ crucified between heaven and earth, head bowed in death, dark storm clouds over Golgotha, distant city silhouette, sacred stillness after the final breath.",
  },
  {
    id: 13,
    title: "Jezus z krzyża zdjęty",
    latin: "Iesus de cruce deponitur",
    scene:
      "The Pietà moment: Jesus taken down from the cross into the arms of Mary and companions, ladder against the rough timber, grief-stricken faces, two distant crosses on the ridge.",
  },
  {
    id: 14,
    title: "Jezus złożony do grobu",
    latin: "Iesus sepulcro conditur",
    scene:
      "Jesus laid in the stone tomb by torchlight, linen shroud, mourning figures sealing the cave entrance, quiet finality of burial.",
  },
];

export function buildStationPrompt(station: Station, styleNotes = "") {
  const notes = styleNotes
    ? `\nAdditional style direction from the user:\n${styleNotes}`
    : "";

  return `Create Station ${station.id} of the Way of the Cross (Via Crucis): "${station.title}".

Scene to depict:
${station.scene}

Composition and format (critical):
- Vertical sacred panel shaped like a stone stele / arched window: flat bottom, vertical sides, rounded semicircular top.
- Small inward semicircular notch cut at the exact top center of the arch (like a hanging-slot).
- The entire painted scene must live inside this arched silhouette; outside the arch is clean pure white background.
- Aspect roughly 52:75 (portrait). Monumental medium-long shot, slight low angle, cinematic framing.

Visual language:
- Cinematic biblical realism, reverent and solemn, not cartoonish, not anime, not modern clothing.
- Muted desaturated earthy palette: browns, stone greys, dusty tans, deep charcoal; restrained crimson only where blood belongs.
- Dramatic chiaroscuro, overcast stormy sky, rough-hewn wood, coarse woven fabrics, weathered skin.
- No text, no captions, no station numbers, no watermarks, no modern logos, no UI chrome.

If a reference image is provided, match its art style, color grading, lighting, fabric rendering, and overall mood as closely as possible while depicting THIS station’s unique scene. Keep the same arched panel framing and white exterior.${notes}`;
}
