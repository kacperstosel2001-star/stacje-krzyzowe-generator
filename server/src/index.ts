import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import multer from "multer";
import { GoogleGenAI } from "@google/genai";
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
  limits: { fileSize: 20 * 1024 * 1024, files: 14 },
});

app.use(cors());
app.use(express.json({ limit: "2mb" }));

const PORT = Number(process.env.PORT || 8787);
const DEFAULT_DIRECTOR = "gpt-6.3-astra";
const DEFAULT_DIRECT_IMAGE_MODEL = "gpt-image-2.6-sunburst";
/** Interactions API — ten sam mechanizm stanu co czat Gemini. */
const DEFAULT_GEMINI_MODEL = "gemini-nano-banana-3";
const MAX_REFS_PER_CALL = 14; // limit Nano Banana na wysokiej wierności obiektów

function requireKey(fromBody: string | undefined, envName: string, label: string) {
  const key = fromBody?.trim() || process.env[envName]?.trim();
  if (!key) {
    throw Object.assign(new Error(`Brak klucza ${label}.`), { status: 401 });
  }
  return key;
}

function getOpenAIClient(apiKey: string) {
  return new OpenAI({ apiKey, timeout: 600_000 });
}

function getGeminiClient(apiKey: string) {
  // response_format.background (opaque/transparent) wymaga v1beta
  return new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: { apiVersion: "v1beta" },
  });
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

function sizeToAspectRatio(size: string): "3:2" | "2:3" | "1:1" {
  if (size === "1024x1536") return "2:3";
  if (size === "1024x1024") return "1:1";
  return "3:2";
}

function qualityToGeminiSize(quality: string): "1K" | "2K" | "4K" {
  if (quality === "low" || quality === "medium") return "1K";
  if (quality === "max" || quality === "xhigh") return "4K";
  return "2K";
}

function extractInteractionImage(interaction: {
  output_image?: { data?: string; mime_type?: string } | null;
  output_text?: string;
}): { b64: string | null; mimeType: string; text: string } {
  const img = interaction.output_image;
  return {
    b64: img?.data || null,
    mimeType: img?.mime_type || "image/jpeg",
    text: interaction.output_text || "",
  };
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    engines: ["gemini", "astra", "direct"],
    geminiModel: DEFAULT_GEMINI_MODEL,
    director: DEFAULT_DIRECTOR,
  });
});

app.get("/api/shots", (_req, res) => {
  res.json({
    shots: SHOTS.map((s) => ({
      id: s.id,
      slug: s.slug,
      title: s.title,
      shortLabel: s.shortLabel,
      defaultPrompt: buildShotPrompt(s, "", false, "gemini"),
    })),
  });
});

app.post(
  "/api/generate",
  upload.fields([
    { name: "references", maxCount: 14 },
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

      const engineRaw =
        typeof req.body.engine === "string" && req.body.engine.trim()
          ? req.body.engine.trim()
          : "gemini";
      const engine =
        engineRaw === "astra" || engineRaw === "direct" || engineRaw === "gemini"
          ? engineRaw
          : "gemini";

      const chained = Boolean(previousResponseId);

      if (!chained && references.length === 0 && !anchor) {
        res.status(400).json({
          error: "Wgraj przynajmniej jedno zdjęcie referencyjne motocykla.",
        });
        return;
      }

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
      const rawQuality =
        typeof req.body.quality === "string" && req.body.quality.trim()
          ? req.body.quality.trim()
          : "high";
      const size =
        typeof req.body.size === "string" && req.body.size.trim()
          ? req.body.size.trim()
          : "1536x1024";

      const promptEngine =
        engine === "direct" ? "direct" : engine === "astra" ? "astra" : "gemini";
      const basePrompt =
        customPrompt || buildShotPrompt(shot, "", chained, promptEngine);
      const prompt = styleNotes
        ? `${basePrompt}\n\nDODATKOWO OD UŻYTKOWNIKA:\n${styleNotes}`
        : basePrompt;

      const apiKeyBody =
        typeof req.body.apiKey === "string" ? req.body.apiKey : undefined;

      console.log(
        `[generate] shot=${shot.id} engine=${engine} model=${requestedModel || "default"} quality=${rawQuality} size=${size} refs=${references.length} chained=${chained}`
      );

      // ---------- Nano Banana 3 — Interactions API (jak czat Gemini) ----------
      if (engine === "gemini") {
        const geminiKey = requireKey(
          apiKeyBody,
          "GEMINI_API_KEY",
          "Gemini API (Nano Banana 3)"
        );
        const geminiModel =
          requestedModel &&
          requestedModel !== "auto" &&
          requestedModel !== "chatgpt" &&
          !requestedModel.startsWith("gpt-")
            ? requestedModel
            : DEFAULT_GEMINI_MODEL;

        const ai = getGeminiClient(geminiKey);
        const aspectRatio = sizeToAspectRatio(size);
        const imageSize = qualityToGeminiSize(rawQuality);
        const thinkingLevel =
          rawQuality === "low" ? "medium" : ("high" as const);

        type InteractionInput =
          | { type: "text"; text: string }
          | { type: "image"; data: string; mime_type: string };

        const input: InteractionInput[] = [{ type: "text", text: prompt }];

        // Pierwszy turn: wrzuć referencje jak w czacie. Follow-up trzyma stan
        // po stronie Google przez previous_interaction_id (bez lokalnej Map).
        if (!chained) {
          const filesForInput = [...references];
          if (anchor) filesForInput.unshift(anchor);
          for (const file of filesForInput.slice(0, MAX_REFS_PER_CALL)) {
            input.push({
              type: "image",
              data: file.buffer.toString("base64"),
              mime_type: file.mimetype || "image/jpeg",
            });
          }
        }

        const interaction = await ai.interactions.create({
          model: geminiModel,
          input,
          previous_interaction_id: chained ? previousResponseId : undefined,
          generation_config: {
            thinking_level: thinkingLevel,
          },
          response_format: {
            type: "image",
            mime_type: "image/jpeg",
            aspect_ratio: aspectRatio,
            image_size: imageSize,
            background: "opaque",
          },
        });

        const extracted = extractInteractionImage(interaction);
        if (!extracted.b64) {
          const detail = extracted.text
            ? ` Gemini: ${extracted.text.slice(0, 400)}`
            : "";
          res.status(502).json({
            error: `Nano Banana 3 nie zwróciło obrazu.${detail}`,
          });
          return;
        }

        res.json({
          shotId: shot.id,
          title: shot.title,
          slug: shot.slug,
          imageBase64: extracted.b64,
          mimeType: extracted.mimeType,
          prompt,
          chained,
          referencesUsed: chained
            ? 0
            : Math.min(
                references.length + (anchor ? 1 : 0),
                MAX_REFS_PER_CALL
              ),
          model: geminiModel,
          director: null,
          responseId: interaction.id,
          engine: "gemini",
        });
        return;
      }

      // ---------- OpenAI paths ----------
      const openaiKey = requireKey(apiKeyBody, "OPENAI_API_KEY", "OpenAI API");
      const client = getOpenAIClient(openaiKey);
      const imageModel =
        requestedModel &&
        requestedModel !== "auto" &&
        requestedModel !== "chatgpt" &&
        !requestedModel.startsWith("gemini")
          ? requestedModel
          : DEFAULT_DIRECT_IMAGE_MODEL;
      const quality = normalizeImageQuality(imageModel, rawQuality);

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

      // Astra as chat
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

      const imageTool: Record<string, unknown> = {
        type: "image_generation",
        action: chained ? "edit" : "auto",
        background: "opaque",
        output_format: "jpeg",
        quality: quality === "auto" ? "auto" : quality,
        size,
        complexity: "high",
      };
      if (
        requestedModel &&
        requestedModel !== "auto" &&
        requestedModel !== "chatgpt" &&
        !requestedModel.startsWith("gemini")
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
          error: `Astra nie zwróciło obrazu.${detail}`,
        });
        return;
      }

      res.json({
        shotId: shot.id,
        title: shot.title,
        slug: shot.slug,
        imageBase64: extracted.b64,
        mimeType: "image/jpeg",
        prompt,
        chained,
        referencesUsed: chained
          ? 0
          : Math.min(references.length + (anchor ? 1 : 0), MAX_REFS_PER_CALL),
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
