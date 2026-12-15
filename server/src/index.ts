import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import multer from "multer";
import OpenAI, { toFile } from "openai";
import { SHOTS, buildShotPrompt } from "./shots.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config();

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 16 },
});

app.use(cors());
app.use(express.json({ limit: "2mb" }));

const PORT = Number(process.env.PORT || 8787);
const DEFAULT_DIRECTOR = "gpt-6.3-astra";
const DEFAULT_IMAGE_MODEL = "gpt-image-2.6-sunburst";
const MAX_REFS_PER_CALL = 16;

function getApiKey(fromBody?: string) {
  const key = fromBody?.trim() || process.env.OPENAI_API_KEY?.trim();
  if (!key) {
    throw Object.assign(new Error("Brak klucza OpenAI API."), { status: 401 });
  }
  return key;
}

function getClient(apiKey: string) {
  return new OpenAI({ apiKey, timeout: 600_000 });
}

function getErrorMessage(error: unknown): string {
  if (!error || typeof error !== "object") {
    return "Nie udało się wygenerować zdjęcia.";
  }
  const err = error as {
    message?: string;
    error?: { message?: string };
  };
  return err.error?.message || err.message || "Nie udało się wygenerować zdjęcia.";
}

function extractImageFromResponse(response: {
  output?: Array<{ type?: string; result?: string | null }>;
}): string | null {
  const calls = (response.output || []).filter(
    (item) => item.type === "image_generation_call" && item.result
  );
  return calls.length ? calls[calls.length - 1].result || null : null;
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    provider: "openai-astra",
    director: DEFAULT_DIRECTOR,
    imageModel: DEFAULT_IMAGE_MODEL,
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

app.post(
  "/api/generate",
  upload.fields([
    { name: "references", maxCount: 16 },
    { name: "anchor", maxCount: 1 },
  ]),
  async (req, res) => {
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

      const filesMap = req.files as
        | { references?: Express.Multer.File[]; anchor?: Express.Multer.File[] }
        | undefined;
      const references = (filesMap?.references || []).slice(0, MAX_REFS_PER_CALL);
      const anchor = filesMap?.anchor?.[0];
      const previousResponseId =
        typeof req.body.previousResponseId === "string"
          ? req.body.previousResponseId.trim()
          : "";
      const chained = Boolean(previousResponseId);

      if (!chained && references.length === 0 && !anchor) {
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
      const director =
        typeof req.body.director === "string" && req.body.director.trim()
          ? req.body.director.trim()
          : DEFAULT_DIRECTOR;
      const imageModel =
        typeof req.body.model === "string" && req.body.model.trim()
          ? req.body.model.trim()
          : DEFAULT_IMAGE_MODEL;
      const quality =
        typeof req.body.quality === "string" && req.body.quality.trim()
          ? req.body.quality.trim()
          : "xhigh";
      const size =
        typeof req.body.size === "string" && req.body.size.trim()
          ? req.body.size.trim()
          : "1536x1024";
      const engine =
        typeof req.body.engine === "string" && req.body.engine.trim()
          ? req.body.engine.trim()
          : "astra";

      const basePrompt = customPrompt || buildShotPrompt(shot, "", chained);
      const prompt = styleNotes
        ? `${basePrompt}\n\nADDITIONAL USER DIRECTION (must obey if it does not contradict identity fidelity):\n${styleNotes}`
        : basePrompt;

      const client = getClient(apiKey);

      // --- Direct Image API (legacy path) ---
      if (engine === "direct") {
        const imageFiles = [];
        if (anchor) {
          imageFiles.push(
            await toFile(anchor.buffer, anchor.originalname || "anchor.jpg", {
              type: anchor.mimetype || "image/jpeg",
            })
          );
        }
        for (const file of references) {
          if (imageFiles.length >= MAX_REFS_PER_CALL) break;
          imageFiles.push(
            await toFile(file.buffer, file.originalname || "reference.jpg", {
              type: file.mimetype || "image/jpeg",
            })
          );
        }

        const result = await client.images.edit({
          model: imageModel,
          image: imageFiles,
          prompt,
          size: size as "1024x1024" | "1536x1024" | "1024x1536",
          quality: quality as "xhigh" | "high" | "medium" | "low",
          background: "opaque",
          output_format: "jpeg",
        });

        const b64 = result.data?.[0]?.b64_json;
        if (!b64) {
          res.status(502).json({ error: "OpenAI nie zwróciło obrazu." });
          return;
        }

        res.json({
          shotId: shot.id,
          title: shot.title,
          slug: shot.slug,
          imageBase64: b64,
          mimeType: "image/jpeg",
          prompt,
          chained: Boolean(anchor),
          referencesUsed: imageFiles.length,
          model: imageModel,
          director: null,
          responseId: null,
          engine: "direct",
        });
        return;
      }

      // --- Astra + image_generation tool (ChatGPT-style) ---
      const content: Array<
        | { type: "input_text"; text: string }
        | { type: "input_image"; detail: "high"; image_url: string }
      > = [
        {
          type: "input_text",
          text: `${prompt}

Use the image_generation tool now. Draw / edit ONE photorealistic auction studio photo for this shot only. Match motorcycle identity, decals, and lettering from the reference photos exactly.`,
        },
      ];

      // First turn (or force-fresh): send references. Follow-ups reuse conversation state.
      if (!chained) {
        const filesForInput = [...references];
        if (anchor) filesForInput.unshift(anchor);
        for (const file of filesForInput.slice(0, MAX_REFS_PER_CALL)) {
          const mime = file.mimetype || "image/jpeg";
          content.push({
            type: "input_image",
            detail: "high",
            image_url: `data:${mime};base64,${file.buffer.toString("base64")}`,
          });
        }
      }

      const response = await client.responses.create({
        model: director,
        previous_response_id: chained ? previousResponseId : undefined,
        input: [
          {
            type: "message",
            role: "user",
            content,
          },
        ],
        tools: [
          {
            type: "image_generation",
            model: imageModel as "gpt-image-2.6-sunburst",
            action: chained ? "edit" : "auto",
            background: "opaque",
            output_format: "jpeg",
            quality: quality as "xhigh" | "high" | "medium" | "low" | "max",
            size: size as "1024x1024" | "1536x1024" | "1024x1536",
            complexity: "high",
          },
        ],
        tool_choice: { type: "image_generation" },
        reasoning: { effort: "high" },
      });

      const b64 = extractImageFromResponse(response);
      if (!b64) {
        res.status(502).json({
          error:
            "Astra nie wygenerowało obrazu (brak image_generation_call). Spróbuj ponownie lub przełącz engine na direct.",
        });
        return;
      }

      res.json({
        shotId: shot.id,
        title: shot.title,
        slug: shot.slug,
        imageBase64: b64,
        mimeType: "image/jpeg",
        prompt,
        chained,
        referencesUsed: chained ? 0 : Math.min(references.length + (anchor ? 1 : 0), MAX_REFS_PER_CALL),
        model: imageModel,
        director,
        responseId: response.id,
        engine: "astra",
      });
    } catch (error) {
      if (req.aborted) return;
      const err = error as { status?: number; message?: string };
      if (/aborted/i.test(err.message || "")) {
        console.warn("[generate] connection aborted");
        return;
      }
      const status = err.status && err.status >= 400 ? err.status : 500;
      const message = getErrorMessage(error);
      console.error("[generate]", message);
      res.status(status).json({ error: message });
    }
  }
);

const server = app.listen(PORT, () => {
  console.log(`Moto Auction Studio API → http://localhost:${PORT}`);
});

server.requestTimeout = 10 * 60 * 1000;
server.headersTimeout = 10 * 60 * 1000 + 5_000;
server.keepAliveTimeout = 120_000;
server.timeout = 10 * 60 * 1000;
