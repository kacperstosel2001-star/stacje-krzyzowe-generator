import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import multer from "multer";
import OpenAI, { toFile } from "openai";
import { STATIONS, buildStationPrompt } from "./stations.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config();

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

app.use(cors());
app.use(express.json({ limit: "2mb" }));

const PORT = Number(process.env.PORT || 8787);

function getClient(apiKey?: string) {
  const key = apiKey?.trim() || process.env.OPENAI_API_KEY?.trim();
  if (!key) {
    throw Object.assign(new Error("Brak klucza OpenAI API."), { status: 401 });
  }
  return new OpenAI({ apiKey: key });
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/stations", (_req, res) => {
  res.json({ stations: STATIONS });
});

app.post("/api/generate", upload.single("reference"), async (req, res) => {
  try {
    const stationId = Number(req.body.stationId);
    const station = STATIONS.find((s) => s.id === stationId);
    if (!station) {
      res.status(400).json({ error: "Nieznana stacja." });
      return;
    }

    const apiKey = typeof req.body.apiKey === "string" ? req.body.apiKey : undefined;
    const styleNotes =
      typeof req.body.styleNotes === "string" ? req.body.styleNotes.trim() : "";
    const model =
      typeof req.body.model === "string" && req.body.model.trim()
        ? req.body.model.trim()
        : "gpt-image-2.5-sunburst";
    const quality =
      typeof req.body.quality === "string" && req.body.quality.trim()
        ? req.body.quality.trim()
        : "high";
    const size =
      typeof req.body.size === "string" && req.body.size.trim()
        ? req.body.size.trim()
        : "1024x1536";

    const prompt = buildStationPrompt(station, styleNotes);
    const client = getClient(apiKey);

    let result;

    if (req.file) {
      const reference = await toFile(
        req.file.buffer,
        req.file.originalname || "reference.png",
        { type: req.file.mimetype || "image/png" }
      );

      result = await client.images.edit({
        model,
        image: [reference],
        prompt,
        size,
        quality,
      });
    } else {
      result = await client.images.generate({
        model,
        prompt,
        size,
        quality,
      });
    }

    const b64 = result.data?.[0]?.b64_json;
    if (!b64) {
      res.status(502).json({ error: "OpenAI nie zwróciło obrazu." });
      return;
    }

    res.json({
      stationId: station.id,
      title: station.title,
      imageBase64: b64,
      mimeType: "image/png",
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
      err.error?.message || err.message || "Nie udało się wygenerować obrazu.";
    console.error("[generate]", message);
    res.status(status).json({ error: message });
  }
});

app.listen(PORT, () => {
  console.log(`Stacje API → http://localhost:${PORT}`);
});
