import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import multer from "multer";
import { GoogleGenAI } from "@google/genai";
import { SHOTS, buildShotPrompt } from "./shots.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config();

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 30 },
});

app.use(cors());
app.use(express.json({ limit: "2mb" }));

const PORT = Number(process.env.PORT || 8787);
const DEFAULT_MODEL = "gemini-3-pro-image";
/** Official per-request reference budget for high-fidelity object locking. */
const MAX_REFS_PER_CALL = 8;

type ImagePart = { data?: string; mime_type?: string; type?: string };

function getApiKey(fromBody?: string) {
  const key = fromBody?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw Object.assign(new Error("Brak klucza Gemini API."), { status: 401 });
  }
  return key;
}

function createClient(apiKey: string) {
  return new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: { apiVersion: "v1beta", timeout: 600_000 },
  });
}

function extractImage(interaction: unknown): { b64: string; mime: string } | null {
  const record = interaction as {
    output_image?: ImagePart;
    outputImage?: ImagePart;
    steps?: Array<{
      type?: string;
      content?: ImagePart[];
    }>;
  };

  const sugar = record.output_image || record.outputImage;
  if (sugar?.data) {
    return {
      b64: sugar.data,
      mime: sugar.mime_type || "image/jpeg",
    };
  }

  if (Array.isArray(record.steps)) {
    for (const step of [...record.steps].reverse()) {
      if (step.type && step.type !== "model_output") continue;
      const imagePart = [...(step.content || [])]
        .reverse()
        .find((part) => part?.type === "image" && part.data);
      if (imagePart?.data) {
        return {
          b64: imagePart.data,
          mime: imagePart.mime_type || "image/jpeg",
        };
      }
    }
  }

  return null;
}

function getErrorMessage(error: unknown): string {
  if (!error || typeof error !== "object") {
    return "Nie udało się wygenerować zdjęcia.";
  }
  const err = error as {
    status?: number;
    message?: string;
    error?: { message?: string; code?: string };
  };
  const nested = err.error?.message;
  if (nested) return nested;
  if (err.message) {
    try {
      const parsed = JSON.parse(err.message) as {
        error?: { message?: string };
      };
      if (parsed.error?.message) return parsed.error.message;
    } catch {
      /* plain string */
    }
    return err.message;
  }
  return "Nie udało się wygenerować zdjęcia.";
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    provider: DEFAULT_MODEL,
    sdk: "@google/genai",
  });
});

app.get("/api/shots", (_req, res) => {
  res.json({
    shots: SHOTS.map((s) => ({
      id: s.id,
      slug: s.slug,
      title: s.title,
      shortLabel: s.shortLabel,
      defaultPrompt: buildShotPrompt(s),
    })),
  });
});

app.post("/api/generate", upload.array("references", 30), async (req, res) => {
  // Prevent proxy/browser from hanging forever without a body if client disconnects.
  req.on("aborted", () => {
    console.warn("[generate] client aborted request");
  });

  try {
    const shotId = Number(req.body.shotId);
    const shot = SHOTS.find((s) => s.id === shotId);
    if (!shot) {
      res.status(400).json({ error: "Nieznany kadr." });
      return;
    }

    const previousInteractionId =
      typeof req.body.previousInteractionId === "string"
        ? req.body.previousInteractionId.trim()
        : "";
    const chained = Boolean(previousInteractionId);

    const files = ((req.files as Express.Multer.File[] | undefined) || []).slice(
      0,
      MAX_REFS_PER_CALL
    );
    if (!chained && files.length === 0) {
      res.status(400).json({
        error: "Wgraj przynajmniej jedno zdjęcie referencyjne motocykla.",
      });
      return;
    }

    const apiKey = getApiKey(
      typeof req.body.apiKey === "string" ? req.body.apiKey : undefined
    );
    const styleNotes =
      typeof req.body.styleNotes === "string" ? req.body.styleNotes.trim() : "";
    const customPrompt =
      typeof req.body.customPrompt === "string"
        ? req.body.customPrompt.trim()
        : "";
    const model =
      typeof req.body.model === "string" && req.body.model.trim()
        ? req.body.model.trim()
        : DEFAULT_MODEL;
    const thinkingLevel =
      typeof req.body.thinkingLevel === "string" && req.body.thinkingLevel.trim()
        ? req.body.thinkingLevel.trim()
        : "high";
    const aspectRatio =
      typeof req.body.aspectRatio === "string" && req.body.aspectRatio.trim()
        ? req.body.aspectRatio.trim()
        : "4:3";
    const imageSize =
      typeof req.body.imageSize === "string" && req.body.imageSize.trim()
        ? req.body.imageSize.trim()
        : "2K";

    const basePrompt = customPrompt || buildShotPrompt(shot, "", chained);
    const prompt = styleNotes
      ? `${basePrompt}\n\nADDITIONAL USER DIRECTION (must obey if it does not contradict identity fidelity):\n${styleNotes}`
      : basePrompt;

    const ai = createClient(apiKey);

    const input: Array<Record<string, string>> = [
      { type: "text", text: prompt },
    ];

    // Follow-up turns reuse server-side session (like Gemini chat) — skip heavy re-upload.
    // First turn (or forced refresh) sends compressed reference photos.
    if (!chained) {
      for (const file of files) {
        input.push({
          type: "image",
          mime_type: file.mimetype || "image/jpeg",
          data: file.buffer.toString("base64"),
        });
      }
    }

    const createParams: Record<string, unknown> = {
      model,
      input,
      store: true,
      generation_config: {
        thinking_level: thinkingLevel,
      },
      response_format: {
        type: "image",
        // JPEG is smaller over the wire than PNG → fewer Failed to fetch on large replies.
        mime_type: "image/jpeg",
        aspect_ratio: aspectRatio,
        image_size: imageSize,
      },
    };
    if (chained) {
      createParams.previous_interaction_id = previousInteractionId;
    }

    const interaction = await ai.interactions.create(createParams as never);
    const interactionId =
      (interaction as { id?: string }).id ||
      (interaction as { interaction_id?: string }).interaction_id ||
      "";

    const image = extractImage(interaction);
    if (!image) {
      res.status(502).json({ error: "Gemini nie zwróciło obrazu." });
      return;
    }

    res.json({
      shotId: shot.id,
      title: shot.title,
      slug: shot.slug,
      imageBase64: image.b64,
      mimeType: image.mime.startsWith("image/") ? image.mime : "image/jpeg",
      prompt,
      interactionId,
      chained,
      referencesUsed: chained ? 0 : files.length,
    });
  } catch (error) {
    if (req.aborted) return;
    const err = error as { status?: number; code?: string; message?: string };
    if (err.code === "ECONNRESET" || /aborted/i.test(err.message || "")) {
      console.warn("[generate] connection reset/aborted");
      return;
    }
    const status = err.status && err.status >= 400 ? err.status : 500;
    const message = getErrorMessage(error);
    console.error("[generate]", message);
    res.status(status).json({ error: message });
  }
});

const server = app.listen(PORT, () => {
  console.log(`Moto Auction Studio API → http://localhost:${PORT}`);
});

server.requestTimeout = 10 * 60 * 1000;
server.headersTimeout = 10 * 60 * 1000 + 5_000;
server.keepAliveTimeout = 120_000;
server.timeout = 10 * 60 * 1000;
