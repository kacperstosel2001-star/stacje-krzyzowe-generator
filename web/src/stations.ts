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
    scene: "Skazanie przed Piłatem",
  },
  {
    id: 2,
    title: "Jezus bierze krzyż na swoje ramiona",
    latin: "Iesus crucem baiulat",
    scene: "Przyjęcie krzyża",
  },
  {
    id: 3,
    title: "Jezus upada po raz pierwszy",
    latin: "Iesus cadit primum",
    scene: "Pierwszy upadek",
  },
  {
    id: 4,
    title: "Jezus spotyka swoją Matkę",
    latin: "Iesus Matrem occurrít",
    scene: "Spotkanie z Maryją",
  },
  {
    id: 5,
    title: "Szymon Cyrenejczyk pomaga nieść krzyż",
    latin: "Simon Cyrenaeus adiuvat",
    scene: "Pomoc Szymona",
  },
  {
    id: 6,
    title: "Święta Weronika ociera twarz Jezusowi",
    latin: "Veronica faciem abstergit",
    scene: "Chusta Weroniki",
  },
  {
    id: 7,
    title: "Jezus upada po raz drugi",
    latin: "Iesus cadit iterum",
    scene: "Drugi upadek",
  },
  {
    id: 8,
    title: "Jezus pociesza płaczące niewiasty",
    latin: "Iesus mulieres consolatur",
    scene: "Niewiasty jerozolimskie",
  },
  {
    id: 9,
    title: "Jezus upada po raz trzeci",
    latin: "Iesus cadit tertio",
    scene: "Trzeci upadek",
  },
  {
    id: 10,
    title: "Jezus z szat obnażony",
    latin: "Iesus vestibus exuitur",
    scene: "Obnażenie",
  },
  {
    id: 11,
    title: "Jezus na krzyż przybity",
    latin: "Iesus cruci affigitur",
    scene: "Przybicie do krzyża",
  },
  {
    id: 12,
    title: "Jezus umiera na krzyżu",
    latin: "Iesus in cruce moritur",
    scene: "Śmierć na krzyżu",
  },
  {
    id: 13,
    title: "Jezus z krzyża zdjęty",
    latin: "Iesus de cruce deponitur",
    scene: "Zdjęcie z krzyża",
  },
  {
    id: 14,
    title: "Jezus złożony do grobu",
    latin: "Iesus sepulcro conditur",
    scene: "Złożenie do grobu",
  },
];

export type StationStatus = "idle" | "queued" | "running" | "done" | "error";

export type StationResult = {
  status: StationStatus;
  imageUrl?: string;
  error?: string;
};
