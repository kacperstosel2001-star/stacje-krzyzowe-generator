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
/** Only used by Direct images.edit fallback — Astra chat omits tool model. */
const DEFAULT_DIRECT_IMAGE_MODEL = "gpt-image-2.6-sunburst";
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
    error?: { message?: string; code?: string | null; param?: string | null };
    content?: Array<{ type?: string; text?: string }>;
  }>;
}): { b64: string | null; assistantText: string; toolError: string | null } {
  const output = response.output || [];
  const calls = output.filter((item) => item.type === "image_generation_call");
  const withResult = [...calls].reverse().find((item) => item.result);
  const failed = [...calls]
    .reverse()
    .find((item) => item.status === "failed" || item.error?.message);
  const texts: string[] = [];
  for (const item of output) {
    if (item.type !== "message" || !item.content) continue;
    for (const part of item.content) {
      if (part.type === "output_text" && part.text) texts.push(part.text);
    }
  }
  let toolError: string | null = null;
  if (!withResult?.result && failed?.error?.message) {
    const bits = [failed.error.message];
    if (failed.error.code) bits.push(`code=${failed.error.code}`);
    if (failed.error.param) bits.push(`param=${failed.error.param}`);
    toolError = bits.join(" · ");
  } else if (!withResult?.result && failed?.status === "failed") {
    toolError = "image_generation_call status=failed";
  }
  return {
    b64: withResult?.result || null,
    assistantText: texts.join("\n").trim(),
    toolError,
  };
}

function supportsXhighQuality(model: string) {
  return /gpt-image-2\.5/.test(model);
}

function normalizeImageQuality(model: string, quality: string) {
  const q = quality.trim() || "high";
  if ((q === "xhigh" || q === "max") && !supportsXhighQuality(model)) {
    return "high";
  }
  return q;
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    provider: "openai-astra-chat",
    director: DEFAULT_DIRECTOR,
    imageModel: "auto",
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
      const requestedModel =
        typeof req.body.model === "string" ? req.body.model.trim() : "";
      const imageModel =
        requestedModel &&
        requestedModel !== "auto" &&
        requestedModel !== "chatgpt"
          ? requestedModel
          : DEFAULT_DIRECT_IMAGE_MODEL;
      const rawQuality =
        typeof req.body.quality === "string" && req.body.quality.trim()
          ? req.body.quality.trim()
          : "high";
      const quality = normalizeImageQuality(imageModel, rawQuality);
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
      console.log(
        `[generate] shot=${shot.id} engine=${engine} director=${director} brush=${
          engine === "astra" &&
          (!requestedModel ||
            requestedModel === "auto" ||
            requestedModel === "chatgpt")
            ? "auto"
            : imageModel
        } quality=${quality} size=${size} refs=${references.length} chained=${chained}`
      );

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

      // ChatGPT-style: Astra chat + bare image_generation tool (NO pinned sunburst/flare).
      // Platform picks the brush; we only pin auction-safe output options + complexity
      // (so Astra's xhigh/max reasoning is not inherited as invalid image complexity).
      const imageTool: Record<string, unknown> = {
        type: "image_generation",
        action: chained ? "edit" : "auto",
        background: "opaque",
        output_format: "jpeg",
        quality: quality === "auto" ? "auto" : quality,
        size,
        complexity: "high",
      };
      // Optional override only when advanced UI sends an explicit brush model.
      if (
        requestedModel &&
        requestedModel !== "auto" &&
        requestedModel !== "chatgpt"
      ) {
        imageTool.model = requestedModel;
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
        // Do not set reasoning.effort — ChatGPT-like defaults for Astra chat.
      });

      const extracted = extractImageFromResponse(
        response as unknown as Parameters<typeof extractImageFromResponse>[0]
      );
      if (!extracted.b64) {
        if (extracted.toolError) {
          console.error("[generate] image tool failed:", extracted.toolError);
          res.status(502).json({ error: extracted.toolError });
          return;
        }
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
        model: (imageTool.model as string) || "auto",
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
      console.error(`[generate] HTTP ${status}:`, message);
      res.status(status).json({ error: message });
    }
  }
);

// Production / published app: serve Vite build from ../web/dist
const webDist = path.resolve(__dirname, "../../web/dist");
app.use(express.static(webDist));
app.get(/^(?!\/api).*/, (_req, res, next) => {
  const indexHtml = path.join(webDist, "index.html");
  res.sendFile(indexHtml, (err) => {
    if (err) next();
  });
});

const server = app.listen(PORT, () => {
  console.log(`Moto Auction Studio API → http://localhost:${PORT}`);
});

server.requestTimeout = 10 * 60 * 1000;
server.headersTimeout = 10 * 60 * 1000 + 5_000;
server.keepAliveTimeout = 120_000;
server.timeout = 10 * 60 * 1000;
