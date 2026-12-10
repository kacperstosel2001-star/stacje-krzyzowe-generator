export type GeneratePayload = {
  stationId: number;
  apiKey: string;
  styleNotes: string;
  model: string;
  quality: string;
  size: string;
  referenceFile: File | null;
};

export type GenerateResponse = {
  stationId: number;
  title: string;
  imageBase64: string;
  mimeType: string;
  prompt: string;
};

export async function generateStation(
  payload: GeneratePayload,
  signal?: AbortSignal
): Promise<GenerateResponse> {
  const form = new FormData();
  form.append("stationId", String(payload.stationId));
  form.append("apiKey", payload.apiKey);
  form.append("styleNotes", payload.styleNotes);
  form.append("model", payload.model);
  form.append("quality", payload.quality);
  form.append("size", payload.size);
  if (payload.referenceFile) {
    form.append("reference", payload.referenceFile);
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
