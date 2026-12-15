export type GeneratePayload = {
  shotId: number;
  apiKey: string;
  styleNotes: string;
  customPrompt: string;
  model: string;
  thinkingLevel: string;
  aspectRatio: string;
  imageSize: string;
  referenceFiles: File[];
};

export type GenerateResponse = {
  shotId: number;
  title: string;
  slug: string;
  imageBase64: string;
  mimeType: string;
  prompt: string;
};

export type ShotListResponse = {
  shots: Array<{
    id: number;
    slug: string;
    title: string;
    shortLabel: string;
    defaultPrompt: string;
  }>;
};

export async function fetchShots(): Promise<ShotListResponse["shots"]> {
  const res = await fetch("/api/shots");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Błąd API (${res.status})`);
  }
  return (data as ShotListResponse).shots;
}

export async function generateShot(
  payload: GeneratePayload,
  signal?: AbortSignal
): Promise<GenerateResponse> {
  const form = new FormData();
  form.append("shotId", String(payload.shotId));
  form.append("apiKey", payload.apiKey);
  form.append("styleNotes", payload.styleNotes);
  form.append("customPrompt", payload.customPrompt);
  form.append("model", payload.model);
  form.append("thinkingLevel", payload.thinkingLevel);
  form.append("aspectRatio", payload.aspectRatio);
  form.append("imageSize", payload.imageSize);
  for (const file of payload.referenceFiles) {
    form.append("references", file);
  }

  const res = await fetch("/api/generate", {
    method: "POST",
    body: form,
    signal,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Błąd API (${res.status})`);
  }

  return data as GenerateResponse;
}
