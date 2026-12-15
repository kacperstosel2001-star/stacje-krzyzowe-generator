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
  previousInteractionId?: string;
};

export type GenerateResponse = {
  shotId: number;
  title: string;
  slug: string;
  imageBase64: string;
  mimeType: string;
  prompt: string;
  interactionId?: string;
  chained?: boolean;
  referencesUsed?: number;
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

/** Keep first-turn uploads light — Pro Image + high thinking is heavy enough. */
export const MAX_REFERENCES_PER_REQUEST = 8;

async function compressReference(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  if (file.size < 700_000) return file;

  const bitmap = await createImageBitmap(file);
  const maxSide = 1600;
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
    canvas.toBlob(resolve, "image/jpeg", 0.8)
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
    message.includes("Load failed") ||
    message.includes("network")
  ) {
    return "Połączenie zerwane (Failed to fetch). Generuj kadry pojedynczo — po 1. kadrze kolejne idą lekkim łańcuchem sesji, bez ponownego uploadu. Odśwież i spróbuj ponownie.";
  }
  return message || "Błąd sieci";
}

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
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
  const chained = Boolean(payload.previousInteractionId?.trim());
  const form = new FormData();
  form.append("shotId", String(payload.shotId));
  form.append("apiKey", payload.apiKey);
  form.append("styleNotes", payload.styleNotes);
  form.append("customPrompt", payload.customPrompt);
  form.append("model", payload.model);
  form.append("thinkingLevel", payload.thinkingLevel);
  form.append("aspectRatio", payload.aspectRatio);
  form.append("imageSize", payload.imageSize);
  if (payload.previousInteractionId?.trim()) {
    form.append("previousInteractionId", payload.previousInteractionId.trim());
  }

  if (!chained) {
    const selected = payload.referenceFiles.slice(0, MAX_REFERENCES_PER_REQUEST);
    const compressed = await Promise.all(selected.map(compressReference));
    for (const file of compressed) {
      form.append("references", file);
    }
  }

  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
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
      lastError = error;
      if ((error as Error)?.name === "AbortError") throw error;
      const msg = (error as Error)?.message || "";
      const retryable =
        msg === "Failed to fetch" ||
        msg.includes("NetworkError") ||
        msg.includes("Load failed") ||
        msg.includes("network");
      if (!retryable || attempt === 3) break;
      await sleep(1200 * attempt);
    }
  }

  throw new Error(networkErrorMessage(lastError));
}
