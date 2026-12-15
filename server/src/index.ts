import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import multer from "multer";
import OpenAI, { toFile } from "openai";
import {
  SHOTS,
  buildAstraToolInstruction,
  buildShotPrompt,
} from "./shots.js";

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
    code?: string;
    error?: { message?: string; code?: string; type?: string; param?: string };
  };
  const nested = err.error;
  if (nested?.message) {
    const bits = [nested.message];
    if (nested.code) bits.push(`code=${nested.code}`);
    if (nested.param) bits.push(`param=${nested.param}`);
    return bits.join(" · ");
  }
  if (err.message) {
    try {
      const parsed = JSON.parse(err.message) as {
        error?: { message?: string; code?: string; param?: string };
      };
      if (parsed.error?.message) {
        const bits = [parsed.error.message];
        if (parsed.error.code) bits.push(`code=${parsed.error.code}`);
        if (parsed.error.param) bits.push(`param=${parsed.error.param}`);
        return bits.join(" · ");
      }
    } catch {
      /* plain */
    }
    return err.message;
  }
  return "Nie udało się wygenerować zdjęcia.";
}

function extractImageFromResponse(response: {
  output?: Array<{
    type?: string;
    result?: string | null;
    status?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
}): { b64: string | null; assistantText: string } {
  const output = response.output || [];
  const calls = output.filter((item) => item.type === "image_generation_call");
  const withResult = [...calls].reverse().find((item) => item.result);
  const texts: string[] = [];
  for (const item of output) {
    if (item.type !== "message" || !item.content) continue;
    for (const part of item.content) {
      if (part.type === "output_text" && part.text) texts.push(part.text);
    }
  }
  return {
    b64: withResult?.result || null,
    assistantText: texts.join("\n").trim(),
  };
}

function isImage26(model: string) {
  return /gpt-image-2\.6/.test(model);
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
          : "high";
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

${buildAstraToolInstruction(shot, chained)}`,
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

      // Avoid inheriting unsupported complexity from reasoning.effort onto the
      // image tool. Set complexity only for GPT Image 2.6; omit for others.
      const imageTool: Record<string, unknown> = {
        type: "image_generation",
        model: imageModel,
        action: chained ? "edit" : "auto",
        background: "opaque",
        output_format: "jpeg",
        quality,
        size,
      };
      if (isImage26(imageModel)) {
        imageTool.complexity = "high";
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
        tools: [imageTool as never],
        tool_choice: { type: "image_generation" },
        // Omit reasoning.effort — it can be forwarded as unsupported image complexity.
      });

      const extracted = extractImageFromResponse(
        response as unknown as Parameters<typeof extractImageFromResponse>[0]
      );
      if (!extracted.b64) {
        const detail = extracted.assistantText
          ? ` Astra: ${extracted.assistantText.slice(0, 400)}`
          : "";
        res.status(502).json({
          error: `Astra nie zwróciło obrazu.${detail} Sprawdź dostęp do gpt-6.3-astra / image models albo użyj silnika Direct.`,
        });
        return;
      }
      const b64 = extracted.b64;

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
