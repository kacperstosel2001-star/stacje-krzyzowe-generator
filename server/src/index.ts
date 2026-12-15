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
  limits: { fileSize: 20 * 1024 * 1024, files: 14 },
});

app.use(cors());
app.use(express.json({ limit: "2mb" }));

const PORT = Number(process.env.PORT || 8787);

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
    httpOptions: { apiVersion: "v1beta", timeout: 300_000 },
  });
}

function extractImage(interaction: unknown): { b64: string; mime: string } | null {
  const record = interaction as {
    outputs?: ImagePart[];
    output_image?: ImagePart;
    steps?: Array<{ type?: string; content?: ImagePart[] }>;
  };

  const fromOutputs = [...(record.outputs || [])]
    .reverse()
    .find((part) => part?.type === "image" && part.data);
  if (fromOutputs?.data) {
    return {
      b64: fromOutputs.data,
      mime: fromOutputs.mime_type || "image/png",
    };
  }

  if (record.output_image?.data) {
    return {
      b64: record.output_image.data,
      mime: record.output_image.mime_type || "image/png",
    };
  }

  if (Array.isArray(record.steps)) {
    for (const step of [...record.steps].reverse()) {
      const imagePart = [...(step.content || [])]
        .reverse()
        .find((part) => part?.type === "image" && part.data);
      if (imagePart?.data) {
        return {
          b64: imagePart.data,
          mime: imagePart.mime_type || "image/png",
        };
      }
    }
  }

  return null;
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, provider: "gemini-nano-banana-3" });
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

app.post("/api/generate", upload.array("references", 14), async (req, res) => {
  try {
    const shotId = Number(req.body.shotId);
    const shot = SHOTS.find((s) => s.id === shotId);
    if (!shot) {
      res.status(400).json({ error: "Nieznany kadr." });
      return;
    }

    const files = (req.files as Express.Multer.File[] | undefined) || [];
    if (files.length === 0) {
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
        : "gemini-nano-banana-3";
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

    const basePrompt = customPrompt || buildShotPrompt(shot);
    const prompt = styleNotes
      ? `${basePrompt}\n\nADDITIONAL USER DIRECTION (must obey if it does not contradict identity fidelity):\n${styleNotes}`
      : basePrompt;

    const ai = createClient(apiKey);

    const input = [
      { type: "text" as const, text: prompt },
      ...files.map((file) => ({
        type: "image" as const,
        mime_type: (file.mimetype || "image/jpeg") as
          | "image/png"
          | "image/jpeg"
          | "image/webp",
        data: file.buffer.toString("base64"),
      })),
    ];

    const interaction = await ai.interactions.create({
      model,
      input,
      generation_config: {
        thinking_level: thinkingLevel as "minimal" | "medium" | "high",
        image_config: {
          aspect_ratio: aspectRatio as "4:3" | "3:2" | "16:9" | "1:1",
          image_size: imageSize as "1K" | "2K" | "4K",
        },
      },
      response_modalities: ["image"],
      response_format: {
        type: "image",
        mime_type: "image/png",
        aspect_ratio: aspectRatio,
        image_size: imageSize,
      },
    });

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
      mimeType: image.mime.startsWith("image/") ? image.mime : "image/png",
      prompt,
    });
  } catch (error) {
    const err = error as {
      status?: number;
      message?: string;
      error?: { message?: string };
    };
    const status = err.status && err.status >= 400 ? err.status : 500;
    const message =
      err.error?.message || err.message || "Nie udało się wygenerować zdjęcia.";
    console.error("[generate]", message);
    res.status(status).json({ error: message });
  }
});

app.listen(PORT, () => {
  console.log(`Moto Auction Studio API → http://localhost:${PORT}`);
});
