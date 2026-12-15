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

/** Gemini Nano Banana officially accepts up to 14 reference images per call. */
export const MAX_REFERENCES_PER_REQUEST = 14;

async function compressReference(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  // Skip tiny files — already fine for upload.
  if (file.size < 900_000) return file;

  const bitmap = await createImageBitmap(file);
  const maxSide = 2048;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return file;
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85)
  );
  if (!blob || blob.size >= file.size) return file;

  const name = file.name.replace(/\.\w+$/, "") + ".jpg";
  return new File([blob], name, { type: "image/jpeg" });
}

function networkErrorMessage(error: unknown): string {
  const name = (error as Error)?.name;
  const message = (error as Error)?.message || "";
  if (name === "AbortError") throw error;
  if (
    message === "Failed to fetch" ||
    message.includes("NetworkError") ||
    message.includes("Load failed")
  ) {
    return "Połączenie z serwerem zerwane (Failed to fetch). Najczęściej: za duże referencje albo timeout przy długim generowaniu. Odśwież stronę, spróbuj mniej/mniejszych zdjęć i wygeneruj kadr jeszcze raz.";
  }
  return message || "Błąd sieci";
}

export async function fetchShots(): Promise<ShotListResponse["shots"]> {
  try {
    const res = await fetch("/api/shots");
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Błąd API (${res.status})`);
    }
    return (data as ShotListResponse).shots;
  } catch (error) {
    throw new Error(networkErrorMessage(error));
  }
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

  const selected = payload.referenceFiles.slice(0, MAX_REFERENCES_PER_REQUEST);
  const compressed = await Promise.all(selected.map(compressReference));
  for (const file of compressed) {
    form.append("references", file);
  }

  try {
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
  } catch (error) {
    throw new Error(networkErrorMessage(error));
  }
}
