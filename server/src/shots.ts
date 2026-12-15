export type Shot = {
  id: number;
  slug: string;
  title: string;
  shortLabel: string;
  camera: string;
  framing: string;
  focus: string;
};

export const SHOTS: Shot[] = [
  {
    id: 1,
    slug: "01-left-profile",
    title: "Lewy bok — pełny profil",
    shortLabel: "Lewy bok",
    camera:
      "camera at motorcycle height, exact left side orthographic profile, bike parallel to the frame edge",
    framing:
      "full motorcycle from front tire tip to rear tire tip, centered, with modest white margin around",
    focus:
      "complete left silhouette: tank, fairing, engine, wheels, exhaust, seat, handlebars as visible from the left",
  },
  {
    id: 2,
    slug: "02-front",
    title: "Przód — centralnie na wprost",
    shortLabel: "Przód",
    camera:
      "camera dead-center in front of the motorcycle, lens at headlight height, perfectly symmetrical frontal view",
    framing:
      "full motorcycle front view, both handlebar ends visible, wheels and body centered",
    focus:
      "headlight, front fender, fork, handlebars, mirrors, front wheel, and any frontal graphics exactly as on the references",
  },
  {
    id: 3,
    slug: "03-right-profile",
    title: "Prawy bok — pełny profil",
    shortLabel: "Prawy bok",
    camera:
      "camera at motorcycle height, exact right side orthographic profile, bike parallel to the frame edge",
    framing:
      "full motorcycle from front tire tip to rear tire tip, centered, with modest white margin around",
    focus:
      "complete right silhouette: tank, fairing, engine, wheels, exhaust, seat, handlebars as visible from the right",
  },
  {
    id: 4,
    slug: "04-rear",
    title: "Tył — centralnie na wprost",
    shortLabel: "Tył",
    camera:
      "camera dead-center behind the motorcycle, lens at taillight height, perfectly symmetrical rear view",
    framing:
      "full motorcycle rear view, both sides of the rear body visible, centered",
    focus:
      "taillight, rear fender, rear tire, exhaust outlets, seat rear, plate mount area and rear graphics exactly as referenced",
  },
  {
    id: 5,
    slug: "05-front-left-45",
    title: "Przedni lewy skos 45°",
    shortLabel: "Skos PL",
    camera:
      "camera at a true 45-degree front-left three-quarter angle, slightly below eye level of a standing adult",
    framing:
      "full motorcycle three-quarter view emphasizing the front left corner",
    focus:
      "front left volume: headlight, left fairing/tank graphics, left fork, front wheel, left handlebar controls",
  },
  {
    id: 6,
    slug: "06-rear-right-45",
    title: "Tylny prawy skos 45°",
    shortLabel: "Skos TP",
    camera:
      "camera at a true 45-degree rear-right three-quarter angle, motorcycle height",
    framing:
      "full motorcycle three-quarter view emphasizing the rear right corner",
    focus:
      "rear right volume: seat, rear bodywork, right exhaust path, rear wheel, right-side graphics",
  },
  {
    id: 7,
    slug: "07-handlebar-closeup",
    title: "Zbliżenie kierownicy",
    shortLabel: "Kierownica",
    camera: "tight close-up from slightly above and in front of the handlebars",
    framing: "handlebar assembly fills the frame; no need to show the whole bike",
    focus:
      "grips, brake/clutch levers, switchgear, mirrors mounts, and instrument cluster area exactly as on the references — no invented buttons or screens",
  },
  {
    id: 8,
    slug: "08-front-tire",
    title: "Zbliżenie przedniej opony",
    shortLabel: "Opona przód",
    camera:
      "close-up of the front tire sidewall and tread, camera near ground level looking across the tire",
    framing: "front tire and rim dominate; part of the fork/brake may appear naturally",
    focus:
      "real tread pattern, wear, sidewall markings and rim design exactly matching the references — do not beautify or invent tread",
  },
  {
    id: 9,
    slug: "09-rear-tire",
    title: "Zbliżenie tylnej opony",
    shortLabel: "Opona tył",
    camera: "close-up of the rear tire sidewall and tread, camera near ground level",
    framing: "rear tire and rim dominate; swingarm/brake may appear naturally",
    focus:
      "real rear tread pattern, wear, sidewall markings and rim design exactly matching the references — do not beautify or invent tread",
  },
  {
    id: 10,
    slug: "10-front-brakes",
    title: "Zbliżenie przednich hamulców",
    shortLabel: "Hamulce przód",
    camera: "macro/close-up of the front brake assembly",
    framing: "front brake disc, caliper and nearby fork hardware fill the frame",
    focus:
      "disc, caliper, bolts, hose routing and rotor design exactly as visible on the references — no extra discs or invented parts",
  },
  {
    id: 11,
    slug: "11-rear-brakes",
    title: "Zbliżenie tylnych hamulców",
    shortLabel: "Hamulce tył",
    camera: "macro/close-up of the rear brake assembly",
    framing: "rear brake disc, caliper and nearby swingarm/hub hardware fill the frame",
    focus:
      "rear disc, caliper, bolts and rotor design exactly as visible on the references — no invented dual-disc or wrong caliper",
  },
  {
    id: 12,
    slug: "12-cockpit",
    title: "Zbliżenie kokpitu / licznika",
    shortLabel: "Kokpit",
    camera: "rider's-eye close-up of the instrument cluster / dashboard",
    framing:
      "gauge cluster and immediate surround fill the frame; handlebar tops may crop naturally",
    focus:
      "display shape, dials, warning lights, mounting and any visible readouts exactly as on the references — never invent a different screen, font, or layout",
  },
];

const TEXT_LOCK = `TEXT / DECAL LOCK (highest priority — this is where previous results failed):
- Every logo, badge, stripe, vinyl graphic, and printed word on the motorcycle must match the references letter-for-letter.
- Keep exact spelling, letter shapes, kerning, font weight, case, color, outline, and placement. No warped, melted, duplicated, or gibberish text.
- If a word/logo is only partly visible in the references, keep it partly visible — do not invent the missing letters.
- Prefer slightly softer paint/metal over wrong typography. Wrong text = failed image.`;

export function buildShotPrompt(shot: Shot, extraNotes = "", chained = false) {
  const notes = extraNotes.trim()
    ? `\n\nADDITIONAL USER DIRECTION (must obey if it does not contradict identity fidelity):\n${extraNotes.trim()}`
    : "";

  if (chained) {
    return `Continue the SAME motorcycle studio auction session from the previous turn.

NEW SHOT ONLY — change camera/framing, keep the identical bike:
SHOT ${shot.id}/12 — ${shot.title}
Camera: ${shot.camera}.
Framing: ${shot.framing}.
Primary focus: ${shot.focus}.

${TEXT_LOCK}

Keep brand, model, color, paint, proportions, parts, damage, and every decal/logo EXACTLY as already established. Do not redesign anything.
White seamless #FFFFFF studio background, soft contact shadow, photoreal camera photo (not CGI).
OUTPUT: one still for this shot only.${notes}`;
  }

  return `TASK: Create ONE photorealistic auction listing photograph of THIS EXACT motorcycle from the attached reference photos.

SHOT ${shot.id}/12 — ${shot.title}
Camera: ${shot.camera}.
Framing: ${shot.framing}.
Primary focus: ${shot.focus}.

IDENTITY LOCK (critical — failure here ruins the listing):
- This must be the SAME physical motorcycle as in the references: same brand, model, year look, color, paint, proportions, stance, and equipment.
- ${TEXT_LOCK}
- Keep original wheels, tires, handlebars, mirrors, lights, exhaust, seat, fairings, tank, and every visible accessory.
- Do NOT add, remove, relocate, duplicate, or invent parts (no second exhaust, no extra disc, no wrong dash, no extra mirrors).
- Do NOT invent details that are not visible on the references.
- Do NOT repair, clean up, or hide damage, scratches, scuffs, missing pieces, dirty areas, or uneven wear — show them honestly.
- Do NOT change construction, geometry, or body lines.

STUDIO LOOK (one consistent session):
- Seamless pure white background #FFFFFF, no floor line, no seamless curve gradient bands, no props.
- Soft professional studio lighting, even and clean, subtle natural contact shadow under the tires only.
- Sharp, well-exposed product photography as if shot with a real camera (not 3D render, not illustration, not CGI sheen).
- No people, no stands, no tools, no text overlays, no watermarks, no logos added by the camera, no UI chrome.
- Match lighting and white-balance consistency with a professional e-commerce motorcycle shoot.

OUTPUT: a single still photo for this shot only.${notes}`;
}
