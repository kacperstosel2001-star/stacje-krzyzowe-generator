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
      "eye-level camera, pure left-side orthographic profile, motorcycle perfectly parallel to the frame, no foreshortening",
    framing:
      "entire bike tip-to-tip in frame, centered, small even white margins, wheels fully visible, no crop of mirrors or exhaust",
    focus:
      "full left flank: tank/fairing graphics, engine cases, left exhaust path, wheels, seat, left controls exactly as in the references",
  },
  {
    id: 2,
    slug: "02-front",
    title: "Przód — centralnie na wprost",
    shortLabel: "Przód",
    camera:
      "dead-center front view, lens at headlight height, perfectly symmetrical, motorcycle facing the camera straight on",
    framing:
      "full front of the motorcycle, both handlebar ends and both mirrors visible, front wheel centered",
    focus:
      "headlight shape, front fender, fork tubes, brake discs/calipers if visible, handlebars, and every front graphic/logo exactly as referenced",
  },
  {
    id: 3,
    slug: "03-right-profile",
    title: "Prawy bok — pełny profil",
    shortLabel: "Prawy bok",
    camera:
      "eye-level camera, pure right-side orthographic profile, motorcycle perfectly parallel to the frame, no foreshortening",
    framing:
      "entire bike tip-to-tip in frame, centered, small even white margins, wheels fully visible",
    focus:
      "full right flank: tank/fairing graphics, engine, right-side exhaust routing, wheels, seat, right controls exactly as in the references",
  },
  {
    id: 4,
    slug: "04-rear",
    title: "Tył — centralnie na wprost",
    shortLabel: "Tył",
    camera:
      "dead-center rear view, lens at taillight height, perfectly symmetrical, looking straight at the back of the bike",
    framing:
      "full rear of the motorcycle centered, both sides of the rear body visible, rear tire fully in frame",
    focus:
      "taillight, rear fender/seat cowl, exhaust outlets, swingarm/rear tire, plate mount area, and every rear graphic/logo exactly as referenced",
  },
  {
    id: 5,
    slug: "05-front-left-45",
    title: "Przedni lewy skos 45°",
    shortLabel: "Skos PL",
    camera:
      "true 45° front-left three-quarter angle, camera slightly below standing adult eye level, motorcycle pointed toward camera-left",
    framing:
      "full motorcycle three-quarter view, front and left side both readable, no extreme wide-angle distortion",
    focus:
      "front-left volume: headlight, left fairing/tank decals, left fork, front wheel, left switchgear — copy decals from references",
  },
  {
    id: 6,
    slug: "06-rear-right-45",
    title: "Tylny prawy skos 45°",
    shortLabel: "Skos TP",
    camera:
      "true 45° rear-right three-quarter angle, motorcycle height, looking toward the rear right corner",
    framing:
      "full motorcycle three-quarter view, rear and right side both readable",
    focus:
      "rear-right volume: seat/cowl, right bodywork graphics, exhaust path, rear wheel — copy decals from references",
  },
  {
    id: 7,
    slug: "07-handlebar-closeup",
    title: "Zbliżenie kierownicy",
    shortLabel: "Kierownica",
    camera:
      "tight product close-up from slightly above and in front of the handlebars",
    framing:
      "handlebar assembly fills most of the frame; whole bike not required",
    focus:
      "grips, brake/clutch levers, switch blocks, mirror mounts, and nearby instruments exactly as referenced — do not invent buttons, screens, or layouts",
  },
  {
    id: 8,
    slug: "08-front-tire",
    title: "Zbliżenie przedniej opony",
    shortLabel: "Opona przód",
    camera:
      "low near-ground close-up across the front tire sidewall and tread",
    framing: "front tire and rim dominate; fork/brake may appear naturally",
    focus:
      "real tread pattern, wear, sidewall markings, and rim design matching references — do not beautify, invent tread, or change tire brand marks",
  },
  {
    id: 9,
    slug: "09-rear-tire",
    title: "Zbliżenie tylnej opony",
    shortLabel: "Opona tył",
    camera: "low near-ground close-up across the rear tire sidewall and tread",
    framing: "rear tire and rim dominate; swingarm/brake may appear naturally",
    focus:
      "real rear tread pattern, wear, sidewall markings, and rim design matching references — do not beautify or invent tread",
  },
  {
    id: 10,
    slug: "10-front-brakes",
    title: "Zbliżenie przednich hamulców",
    shortLabel: "Hamulce przód",
    camera: "macro/close-up of the front brake assembly",
    framing: "front disc, caliper, and nearby fork hardware fill the frame",
    focus:
      "disc count/shape, caliper body, bolts, hose routing exactly as referenced — no extra discs or invented parts",
  },
  {
    id: 11,
    slug: "11-rear-brakes",
    title: "Zbliżenie tylnych hamulców",
    shortLabel: "Hamulce tył",
    camera: "macro/close-up of the rear brake assembly",
    framing: "rear disc, caliper, and nearby swingarm/hub hardware fill the frame",
    focus:
      "rear disc/caliper design exactly as referenced — no invented dual-disc or wrong caliper",
  },
  {
    id: 12,
    slug: "12-cockpit",
    title: "Zbliżenie kokpitu / licznika",
    shortLabel: "Kokpit",
    camera: "rider's-eye close-up of the instrument cluster / dashboard",
    framing:
      "gauge/display cluster fills the frame; handlebar tops may crop naturally",
    focus:
      "exact display/dial shape, bezel, icons, fonts, and layout from references — never invent a different screen or readout",
  },
];

const STUDIO = `STUDIO LOOK:
- Seamless pure white background #FFFFFF only (no grey sweep, no floor line, no props, no people).
- Soft professional studio lighting, even exposure, subtle natural contact shadow under the tires only.
- Photoreal DSLR product photo: sharp, natural materials, real rubber/metal/paint — NOT CGI, NOT illustration, NOT plastic render.`;

const IDENTITY = `IDENTITY LOCK (fail the image if broken):
- Same physical motorcycle as the references: brand, model, color, paint, proportions, stance, equipment.
- Keep original wheels, tires, bars, mirrors, lights, exhaust, seat, fairings, tank, fasteners, and accessories.
- Do NOT add/remove/duplicate/relocate parts.
- Do NOT invent unseen details.
- Do NOT repair or hide scratches, scuffs, dirt, missing pieces, or wear.`;

const TEXT_LOCK = `TEXT / DECAL LOCK (highest priority):
- Copy every logo, badge, stripe, vinyl wrap, and printed word letter-for-letter from the references.
- Exact spelling, glyph shapes, kerning, weight, case, color, outline, scale, and placement.
- No warped, melted, mirrored, duplicated, or gibberish text.
- If text is only partly visible in references, keep it partly visible — do not invent missing letters.
- Wrong typography = failed auction photo. Prefer imperfect paint over wrong letters.`;

export function buildShotPrompt(shot: Shot, extraNotes = "", chained = false) {
  const notes = extraNotes.trim()
    ? `\n\nADDITIONAL USER DIRECTION (obey unless it breaks identity/text lock):\n${extraNotes.trim()}`
    : "";

  if (chained) {
    return `Edit the previous studio motorcycle photo into a NEW camera angle of the SAME bike.

SHOT ${shot.id}/12 — ${shot.title}
Camera: ${shot.camera}.
Framing: ${shot.framing}.
Primary focus: ${shot.focus}.

${IDENTITY}
${TEXT_LOCK}
${STUDIO}

Change ONLY camera angle / framing for this shot. Keep the identical motorcycle, decals, colors, damage, and parts already established in the session.
Draw ONE still auction photo for this shot only.${notes}`;
  }

  return `Draw ONE photorealistic motorcycle auction listing photo from the attached reference photos of THIS exact bike.

SHOT ${shot.id}/12 — ${shot.title}
Camera: ${shot.camera}.
Framing: ${shot.framing}.
Primary focus: ${shot.focus}.

Use the reference photos as ground truth for identity, decals, and parts. Where references disagree, prefer the clearest close-up of that detail.

${IDENTITY}
${TEXT_LOCK}
${STUDIO}

No watermark, no caption, no UI chrome, no extra logos added by the camera.
Draw ONE still for this shot only.${notes}`;
}

/** Extra instruction forced into the Astra Responses turn. */
export function buildAstraToolInstruction(shot: Shot, chained: boolean) {
  if (chained) {
    return `Call the image_generation tool now and EDIT the motorcycle from this conversation into shot ${shot.id}/12 (${shot.title}). Keep identity and all decals/lettering identical. White #FFFFFF studio background. Output one JPEG photo only.`;
  }
  return `Call the image_generation tool now and DRAW shot ${shot.id}/12 (${shot.title}) of the exact motorcycle in the reference images. Match every decal and letter exactly. White #FFFFFF studio background. Output one JPEG photo only.`;
}
