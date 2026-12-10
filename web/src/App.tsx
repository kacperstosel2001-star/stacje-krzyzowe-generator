import { useEffect, useMemo, useRef, useState } from "react";
import JSZip from "jszip";
import { saveAs } from "file-saver";
import { generateStation } from "./api";
import { STATIONS, type StationResult } from "./stations";

const STORAGE_KEY = "stacje-openai-key";

function emptyResults(): Record<number, StationResult> {
  return Object.fromEntries(
    STATIONS.map((s) => [s.id, { status: "idle" as const }])
  );
}

function roman(n: number) {
  const map: [number, string][] = [
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let left = n;
  let out = "";
  for (const [v, s] of map) {
    while (left >= v) {
      out += s;
      left -= v;
    }
  }
  return out;
}

export default function App() {
  const [apiKey, setApiKey] = useState(
    () => localStorage.getItem(STORAGE_KEY) || ""
  );
  const [styleNotes, setStyleNotes] = useState(
    "Zachowaj ten sam styl malarski, kolorystykę i nastrój co na referencji. Format: łukowa stela z małym wycięciem na górze, białe tło poza kształtem."
  );
  const [model, setModel] = useState("gpt-image-2.5-sunburst");
  const [quality, setQuality] = useState("high");
  const [size, setSize] = useState("1024x1536");
  const [referenceFile, setReferenceFile] = useState<File | null>(null);
  const [referencePreview, setReferencePreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [results, setResults] = useState<Record<number, StationResult>>(emptyResults);
  const [runningAll, setRunningAll] = useState(false);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const resultsRef = useRef(results);

  useEffect(() => {
    resultsRef.current = results;
  }, [results]);

  const doneCount = useMemo(
    () => Object.values(results).filter((r) => r.status === "done").length,
    [results]
  );
  const progress = Math.round((doneCount / STATIONS.length) * 100);

  function persistKey(value: string) {
    setApiKey(value);
    if (value.trim()) localStorage.setItem(STORAGE_KEY, value.trim());
    else localStorage.removeItem(STORAGE_KEY);
  }

  function onPickReference(file: File | null) {
    if (referencePreview) URL.revokeObjectURL(referencePreview);
    if (!file) {
      setReferenceFile(null);
      setReferencePreview(null);
      return;
    }
    setReferenceFile(file);
    setReferencePreview(URL.createObjectURL(file));
  }

  function patchResult(id: number, patch: Partial<StationResult>) {
    setResults((prev) => ({
      ...prev,
      [id]: { ...prev[id], ...patch },
    }));
  }

  async function runOne(stationId: number, signal?: AbortSignal) {
    if (!apiKey.trim()) {
      throw new Error("Wklej klucz OpenAI API.");
    }

    patchResult(stationId, { status: "running", error: undefined });
    setActiveId(stationId);

    const data = await generateStation(
      {
        stationId,
        apiKey: apiKey.trim(),
        styleNotes,
        model,
        quality,
        size,
        referenceFile,
      },
      signal
    );

    const url = `data:${data.mimeType};base64,${data.imageBase64}`;
    patchResult(stationId, { status: "done", imageUrl: url, error: undefined });
    return url;
  }

  async function handleGenerateOne(stationId: number) {
    setGlobalError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      await runOne(stationId, controller.signal);
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
      const message = (error as Error).message || "Błąd generowania";
      patchResult(stationId, { status: "error", error: message });
      setGlobalError(message);
    } finally {
      setActiveId(null);
      abortRef.current = null;
    }
  }

  async function handleGenerateAll() {
    if (!apiKey.trim()) {
      setGlobalError("Wklej klucz OpenAI API.");
      return;
    }

    setGlobalError(null);
    setRunningAll(true);
    const controller = new AbortController();
    abortRef.current = controller;

    setResults((prev) => {
      const next = { ...prev };
      for (const s of STATIONS) {
        if (next[s.id].status !== "done") {
          next[s.id] = { ...next[s.id], status: "queued", error: undefined };
        }
      }
      return next;
    });

    try {
      for (const station of STATIONS) {
        if (controller.signal.aborted) break;
        const existing = resultsRef.current[station.id];
        if (existing?.status === "done" && existing.imageUrl) continue;
        try {
          await runOne(station.id, controller.signal);
        } catch (error) {
          if ((error as Error).name === "AbortError") break;
          const message = (error as Error).message || "Błąd generowania";
          patchResult(station.id, { status: "error", error: message });
          setGlobalError(`Stacja ${station.id}: ${message}`);
        }
      }
    } finally {
      setRunningAll(false);
      setActiveId(null);
      abortRef.current = null;
    }
  }

  function handleStop() {
    abortRef.current?.abort();
    setRunningAll(false);
    setActiveId(null);
    setResults((prev) => {
      const next = { ...prev };
      for (const s of STATIONS) {
        if (next[s.id].status === "queued" || next[s.id].status === "running") {
          next[s.id] = { ...next[s.id], status: "idle" };
        }
      }
      return next;
    });
  }

  function handleClear() {
    handleStop();
    setResults(emptyResults());
    setGlobalError(null);
  }

  async function downloadAll() {
    const zip = new JSZip();
    let count = 0;
    for (const station of STATIONS) {
      const item = results[station.id];
      if (item.status !== "done" || !item.imageUrl) continue;
      const res = await fetch(item.imageUrl);
      const blob = await res.blob();
      const name = `${String(station.id).padStart(2, "0")}-${station.title
        .toLowerCase()
        .replace(/[^a-z0-9ąćęłńóśźż]+/gi, "-")}.png`;
      zip.file(name, blob);
      count += 1;
    }
    if (!count) {
      setGlobalError("Brak gotowych stacji do pobrania.");
      return;
    }
    const archive = await zip.generateAsync({ type: "blob" });
    saveAs(archive, "stacje-krzyzowe.zip");
  }

  function downloadOne(stationId: number, title: string) {
    const item = results[stationId];
    if (!item.imageUrl) return;
    saveAs(
      item.imageUrl,
      `${String(stationId).padStart(2, "0")}-${title
        .toLowerCase()
        .replace(/[^a-z0-9ąćęłńóśźż]+/gi, "-")}.png`
    );
  }

  const busy = runningAll || activeId !== null;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-kicker">Via Crucis · OpenAI</div>
          <h1>Stacje Krzyżowe</h1>
          <p>
            Wgraj referencję stylu, podłącz klucz API i wygeneruj wszystkie 14
            stacji jednym kliknięciem.
          </p>
        </div>
        <div className="top-actions">
          {busy ? (
            <button className="btn btn-danger" type="button" onClick={handleStop}>
              Zatrzymaj
            </button>
          ) : (
            <button
              className="btn btn-primary"
              type="button"
              onClick={handleGenerateAll}
              disabled={!apiKey.trim()}
            >
              Generuj wszystkie →
            </button>
          )}
          <button
            className="btn btn-ghost"
            type="button"
            onClick={downloadAll}
            disabled={doneCount === 0}
          >
            Pobierz ZIP ({doneCount}/14)
          </button>
        </div>
      </header>

      <div className="layout">
        <aside className="panel panel-sticky">
          <h2>Ustawienia</h2>

          <div className="field">
            <label htmlFor="apiKey">Klucz OpenAI API</label>
            <input
              id="apiKey"
              type="password"
              autoComplete="off"
              placeholder="sk-..."
              value={apiKey}
              onChange={(e) => persistKey(e.target.value)}
            />
            <p className="hint">
              Klucz zostaje w przeglądarce (localStorage) i idzie tylko do lokalnego
              serwera.
            </p>
          </div>

          <div className="field">
            <label>Referencja stylu</label>
            <div
              className={`dropzone${dragging ? " is-dragging" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) onPickReference(file);
              }}
            >
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => onPickReference(e.target.files?.[0] || null)}
              />
              {referencePreview ? (
                <img
                  className="dropzone-preview"
                  src={referencePreview}
                  alt="Referencja stylu"
                />
              ) : (
                <div className="dropzone-empty">
                  <strong>Upuść obraz stacji</strong>
                  <span>PNG / JPG — styl, kolorystyka, klimat</span>
                </div>
              )}
            </div>
            {referenceFile ? (
              <button
                className="btn btn-ghost"
                type="button"
                onClick={() => onPickReference(null)}
                style={{ marginTop: "0.35rem" }}
              >
                Usuń referencję
              </button>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor="styleNotes">Dopisek do promptu</label>
            <textarea
              id="styleNotes"
              value={styleNotes}
              onChange={(e) => setStyleNotes(e.target.value)}
            />
          </div>

          <div className="row-2">
            <div className="field">
              <label htmlFor="model">Model</label>
              <select
                id="model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              >
                <option value="gpt-image-2.5-sunburst">gpt-image-2.5-sunburst</option>
                <option value="gpt-image-2.5-flare">gpt-image-2.5-flare</option>
                <option value="gpt-image-2.6-sunburst">gpt-image-2.6-sunburst</option>
                <option value="gpt-image-2.6-flare">gpt-image-2.6-flare</option>
                <option value="gpt-image-1.5">gpt-image-1.5</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="quality">Jakość</label>
              <select
                id="quality"
                value={quality}
                onChange={(e) => setQuality(e.target.value)}
              >
                <option value="high">high</option>
                <option value="medium">medium</option>
                <option value="low">low</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="size">Format</label>
            <select
              id="size"
              value={size}
              onChange={(e) => setSize(e.target.value)}
            >
              <option value="1024x1536">1024×1536 (pion)</option>
              <option value="1024x1024">1024×1024</option>
              <option value="1536x1024">1536×1024 (poziom)</option>
            </select>
          </div>

          <div className="progress-block">
            <div className="progress-meta">
              <span>{runningAll ? "Generowanie…" : "Postęp serii"}</span>
              <span>
                {doneCount}/14 · {progress}%
              </span>
            </div>
            <div className="progress-track" aria-hidden>
              <div className="progress-fill" style={{ width: `${progress}%` }} />
            </div>
          </div>

          <button
            className="btn btn-ghost"
            type="button"
            onClick={handleClear}
            disabled={busy}
          >
            Wyczyść wyniki
          </button>

          {globalError ? <div className="error-banner">{globalError}</div> : null}
        </aside>

        <section className="station-grid" aria-label="14 stacji">
          {STATIONS.map((station) => {
            const item = results[station.id];
            const status = item.status;
            return (
              <article
                key={station.id}
                className={`station-card${status === "running" ? " is-running" : ""}${
                  status === "done" ? " is-done" : ""
                }${status === "error" ? " is-error" : ""}`}
              >
                <div className="station-frame">
                  <div className="arch">
                    {item.imageUrl ? (
                      <img src={item.imageUrl} alt={station.title} />
                    ) : (
                      <div className="arch-placeholder">{roman(station.id)}</div>
                    )}
                  </div>
                  {status !== "idle" ? (
                    <span className={`status-pill ${status}`}>
                      {status === "queued" && "w kolejce"}
                      {status === "running" && "generuję"}
                      {status === "done" && "gotowe"}
                      {status === "error" && "błąd"}
                    </span>
                  ) : null}
                </div>
                <div className="station-meta">
                  <div className="num">Stacja {roman(station.id)}</div>
                  <h3>{station.title}</h3>
                  {station.latin ? <p className="latin">{station.latin}</p> : null}
                  {item.error ? (
                    <p className="hint" style={{ color: "#f0b4a8" }}>
                      {item.error}
                    </p>
                  ) : null}
                </div>
                <div className="station-actions">
                  <button
                    className="btn btn-ghost"
                    type="button"
                    disabled={busy}
                    onClick={() => handleGenerateOne(station.id)}
                  >
                    {item.imageUrl ? "Ponów" : "Generuj"}
                  </button>
                  <button
                    className="btn btn-ghost"
                    type="button"
                    disabled={!item.imageUrl}
                    onClick={() => downloadOne(station.id, station.title)}
                  >
                    Pobierz
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      </div>
    </div>
  );
}
