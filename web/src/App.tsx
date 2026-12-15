import { useEffect, useMemo, useRef, useState } from "react";
import JSZip from "jszip";
import { saveAs } from "file-saver";
import { dataUrlToFile, fetchShots, generateShot, MAX_REFERENCES_PER_REQUEST } from "./api";
import {
  FALLBACK_SHOTS,
  type ShotMeta,
  type ShotResult,
} from "./shots";

const STORAGE_OPENAI = "moto-openai-key";
const STORAGE_GEMINI = "moto-gemini-key";
const STORAGE_ENGINE = "moto-engine";

type Engine = "gemini" | "astra" | "direct";

function emptyResults(shots: { id: number }[]): Record<number, ShotResult> {
  return Object.fromEntries(
    shots.map((s) => [s.id, { status: "idle" as const }])
  );
}

export default function App() {
  const [shots, setShots] = useState<ShotMeta[]>(() =>
    FALLBACK_SHOTS.map((s) => ({ ...s, defaultPrompt: "" }))
  );
  const [prompts, setPrompts] = useState<Record<number, string>>({});
  const [engine, setEngineState] = useState<Engine>(() => {
    const saved = localStorage.getItem(STORAGE_ENGINE);
    return saved === "astra" || saved === "direct" || saved === "gemini"
      ? saved
      : "gemini";
  });
  const [openaiKey, setOpenaiKey] = useState(
    () => localStorage.getItem(STORAGE_OPENAI) || ""
  );
  const [geminiKey, setGeminiKey] = useState(
    () => localStorage.getItem(STORAGE_GEMINI) || ""
  );
  const apiKey = engine === "gemini" ? geminiKey : openaiKey;
  const [styleNotes, setStyleNotes] = useState("");
  const [director] = useState("gpt-6.3-astra");
  const [model, setModel] = useState(() =>
    engine === "gemini" ? "gemini-nano-banana-3" : "auto"
  );
  const [quality, setQuality] = useState("high");
  const [size, setSize] = useState("1536x1024");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [lastAnchorUrl, setLastAnchorUrl] = useState<string | null>(null);
  const [sessionResponseId, setSessionResponseId] = useState<string | null>(null);
  const lastAnchorRef = useRef<string | null>(null);
  const sessionResponseRef = useRef<string | null>(null);
  const [referenceFiles, setReferenceFiles] = useState<File[]>([]);
  const [referencePreviews, setReferencePreviews] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const [refsNotice, setRefsNotice] = useState<string | null>(null);
  const [results, setResults] = useState<Record<number, ShotResult>>(() =>
    emptyResults(FALLBACK_SHOTS)
  );
  const [selectedId, setSelectedId] = useState(1);
  const [runningAll, setRunningAll] = useState(false);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const resultsRef = useRef(results);

  useEffect(() => {
    resultsRef.current = results;
  }, [results]);

  useEffect(() => {
    lastAnchorRef.current = lastAnchorUrl;
  }, [lastAnchorUrl]);

  useEffect(() => {
    sessionResponseRef.current = sessionResponseId;
  }, [sessionResponseId]);

  useEffect(() => {
    let cancelled = false;
    fetchShots()
      .then((list) => {
        if (cancelled || !list?.length) return;
        setShots(list);
        setPrompts(() => {
          const next: Record<number, string> = {};
          for (const shot of list) {
            next[shot.id] = shot.defaultPrompt;
          }
          return next;
        });
        setResults((prev) => {
          const next = { ...emptyResults(list) };
          for (const shot of list) {
            if (prev[shot.id]) next[shot.id] = prev[shot.id];
          }
          return next;
        });
      })
      .catch(() => {
        /* keep fallbacks */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      for (const url of referencePreviews) URL.revokeObjectURL(url);
    };
  }, [referencePreviews]);

  const doneCount = useMemo(
    () => Object.values(results).filter((r) => r.status === "done").length,
    [results]
  );
  const progress = Math.round((doneCount / Math.max(shots.length, 1)) * 100);
  const selected = shots.find((s) => s.id === selectedId) || shots[0];
  const selectedResult = results[selected?.id ?? 1];

  function setEngine(next: Engine) {
    setEngineState(next);
    localStorage.setItem(STORAGE_ENGINE, next);
    setModel(next === "gemini" ? "gemini-nano-banana-3" : "auto");
    // Nowa sesja przy zmianie silnika
    sessionResponseRef.current = null;
    setSessionResponseId(null);
    lastAnchorRef.current = null;
    setLastAnchorUrl(null);
  }

  function persistKey(value: string) {
    if (engine === "gemini") {
      setGeminiKey(value);
      if (value.trim()) localStorage.setItem(STORAGE_GEMINI, value.trim());
      else localStorage.removeItem(STORAGE_GEMINI);
    } else {
      setOpenaiKey(value);
      if (value.trim()) localStorage.setItem(STORAGE_OPENAI, value.trim());
      else localStorage.removeItem(STORAGE_OPENAI);
    }
  }

  function formatBytes(n: number) {
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  function addReferences(files: FileList | File[] | null) {
    if (!files) return;
    const all = Array.from(files);
    const incoming = all.filter((f) =>
      /^image\/(png|jpeg|jpg|webp)$/i.test(f.type)
    );
    if (!incoming.length) {
      setRefsNotice("Nie dodano — wybierz PNG/JPG/WebP.");
      return;
    }
    const room = MAX_REFERENCES_PER_REQUEST - referenceFiles.length;
    const accepted = incoming.slice(0, Math.max(0, room));
    const merged = [...referenceFiles, ...accepted].slice(
      0,
      MAX_REFERENCES_PER_REQUEST
    );
    for (const url of referencePreviews) URL.revokeObjectURL(url);
    setReferenceFiles(merged);
    setReferencePreviews(merged.map((f) => URL.createObjectURL(f)));
    const skipped =
      incoming.length - accepted.length + (all.length - incoming.length);
    const total = merged.reduce((s, f) => s + f.size, 0);
    setRefsNotice(
      skipped > 0
        ? `Wgrano ${merged.length}/${MAX_REFERENCES_PER_REQUEST} · ${formatBytes(total)} (pominięto ${skipped})`
        : `Wgrano ${merged.length} zdjęć · ${formatBytes(total)} — gotowe`
    );
  }

  function removeReference(index: number) {
    const nextFiles = referenceFiles.filter((_, i) => i !== index);
    for (const url of referencePreviews) URL.revokeObjectURL(url);
    setReferenceFiles(nextFiles);
    setReferencePreviews(nextFiles.map((f) => URL.createObjectURL(f)));
    if (!nextFiles.length) setRefsNotice(null);
    else {
      const total = nextFiles.reduce((s, f) => s + f.size, 0);
      setRefsNotice(
        `Wgrano ${nextFiles.length} zdjęć · ${formatBytes(total)} — gotowe`
      );
    }
  }

  function clearReferences() {
    for (const url of referencePreviews) URL.revokeObjectURL(url);
    setReferenceFiles([]);
    setReferencePreviews([]);
    setRefsNotice(null);
  }

  function patchResult(id: number, patch: Partial<ShotResult>) {
    setResults((prev) => ({
      ...prev,
      [id]: { ...prev[id], ...patch },
    }));
  }

  function setPrompt(id: number, value: string) {
    setPrompts((prev) => ({ ...prev, [id]: value }));
  }

  function resetPrompt(id: number) {
    const shot = shots.find((s) => s.id === id);
    if (!shot) return;
    setPrompt(id, shot.defaultPrompt);
  }

  async function runOne(
    shotId: number,
    signal?: AbortSignal,
    opts?: { forceFresh?: boolean }
  ) {
    if (!apiKey.trim()) {
      throw new Error(
        engine === "gemini"
          ? "Wklej klucz Gemini API."
          : "Wklej klucz OpenAI API."
      );
    }
    if (!referenceFiles.length) {
      throw new Error("Wgraj zdjęcia referencyjne motocykla.");
    }

    const forceFresh = Boolean(opts?.forceFresh);
    let anchorFile: File | null = null;
    let previousResponseId: string | undefined;
    if (!forceFresh) {
      if (
        (engine === "astra" || engine === "gemini") &&
        sessionResponseRef.current
      ) {
        previousResponseId = sessionResponseRef.current;
      } else if (lastAnchorRef.current) {
        anchorFile = await dataUrlToFile(
          lastAnchorRef.current,
          `anchor-shot.jpg`
        );
      }
    }

    patchResult(shotId, { status: "running", error: undefined });
    setActiveId(shotId);

    const data = await generateShot(
      {
        shotId,
        apiKey: apiKey.trim(),
        styleNotes,
        customPrompt: prompts[shotId] || "",
        model,
        director,
        engine,
        quality,
        size,
        referenceFiles,
        anchorFile,
        previousResponseId,
      },
      signal
    );

    const url = `data:${data.mimeType};base64,${data.imageBase64}`;
    lastAnchorRef.current = url;
    setLastAnchorUrl(url);
    if (data.responseId) {
      sessionResponseRef.current = data.responseId;
      setSessionResponseId(data.responseId);
    }
    patchResult(shotId, {
      status: "done",
      imageUrl: url,
      error: undefined,
      prompt: data.prompt,
      engine: data.engine || engine,
      director: data.director ?? director,
      model: data.model || model,
      responseId: data.responseId ?? null,
      referencesUsed: data.referencesUsed ?? 0,
    });
    return url;
  }

  async function handleGenerateOne(shotId: number, forceFresh = false) {
    setGlobalError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      await runOne(shotId, controller.signal, { forceFresh });
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
      const message = (error as Error).message || "Błąd generowania";
      patchResult(shotId, { status: "error", error: message });
      setGlobalError(message);
    } finally {
      setActiveId(null);
      abortRef.current = null;
    }
  }

  async function handleGenerateAll() {
    if (!apiKey.trim()) {
      setGlobalError(
        engine === "gemini"
          ? "Wklej klucz Gemini API."
          : "Wklej klucz OpenAI API."
      );
      return;
    }
    if (!referenceFiles.length) {
      setGlobalError("Wgraj zdjęcia referencyjne motocykla.");
      return;
    }

    setGlobalError(null);
    setRunningAll(true);
    const controller = new AbortController();
    abortRef.current = controller;
    lastAnchorRef.current = null;
    setLastAnchorUrl(null);
    sessionResponseRef.current = null;
    setSessionResponseId(null);

    setResults((prev) => {
      const next = { ...prev };
      for (const s of shots) {
        if (next[s.id].status !== "done") {
          next[s.id] = { ...next[s.id], status: "queued", error: undefined };
        }
      }
      return next;
    });

    try {
      for (const shot of shots) {
        if (controller.signal.aborted) break;
        const existing = resultsRef.current[shot.id];
        if (existing?.status === "done" && existing.imageUrl) continue;
        setSelectedId(shot.id);
        try {
          await runOne(shot.id, controller.signal);
          await new Promise((r) => setTimeout(r, 600));
        } catch (error) {
          if ((error as Error).name === "AbortError") break;
          const message = (error as Error).message || "Błąd generowania";
          patchResult(shot.id, { status: "error", error: message });
          setGlobalError(`Kadr ${shot.id}: ${message}`);
          break;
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
      for (const s of shots) {
        if (next[s.id].status === "queued" || next[s.id].status === "running") {
          next[s.id] = { ...next[s.id], status: "idle" };
        }
      }
      return next;
    });
  }

  function handleClearResults() {
    handleStop();
    setResults(emptyResults(shots));
    setGlobalError(null);
    lastAnchorRef.current = null;
    setLastAnchorUrl(null);
    sessionResponseRef.current = null;
    setSessionResponseId(null);
  }

  async function downloadAll() {
    const zip = new JSZip();
    let count = 0;
    for (const shot of shots) {
      const item = results[shot.id];
      if (item.status !== "done" || !item.imageUrl) continue;
      const res = await fetch(item.imageUrl);
      const blob = await res.blob();
      zip.file(`${shot.slug}.jpg`, blob);
      count += 1;
    }
    if (!count) {
      setGlobalError("Brak gotowych kadrów do pobrania.");
      return;
    }
    const archive = await zip.generateAsync({ type: "blob" });
    saveAs(archive, "moto-aukcja-sesja.zip");
  }

  function downloadOne(shot: ShotMeta) {
    const item = results[shot.id];
    if (!item.imageUrl) return;
    saveAs(item.imageUrl, `${shot.slug}.jpg`);
  }

  const busy = runningAll || activeId !== null;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <p className="brand-kicker">
            {engine === "gemini"
              ? "Nano Banana 3 · czat Gemini"
              : engine === "astra"
                ? "GPT-6.3 Astra · czat"
                : "Direct images.edit"}
          </p>
          <h1>Moto Auction Studio</h1>
          <p>
            Krótkie polskie prompty jak w Gemini Chat. Wybierz silnik: Nano
            Banana 3 albo Astra. Kadry idą w jednej sesji czatu.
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
              disabled={!apiKey.trim() || referenceFiles.length === 0}
            >
              Generuj po kolei (sesja)
            </button>
          )}
          <button
            className="btn btn-ghost"
            type="button"
            onClick={downloadAll}
            disabled={doneCount === 0}
          >
            Pobierz ZIP ({doneCount}/{shots.length})
          </button>
        </div>
      </header>

      <div className="layout">
        <aside className="panel panel-sticky">
          <h2>Ustawienia</h2>

          <div className="field">
            <label htmlFor="apiKey">
              {engine === "gemini" ? "Klucz Gemini API" : "Klucz OpenAI API"}
            </label>
            <input
              id="apiKey"
              type="password"
              autoComplete="off"
              placeholder={engine === "gemini" ? "AIza..." : "sk-..."}
              value={apiKey}
              onChange={(e) => persistKey(e.target.value)}
            />
            <p className="hint">
              {engine === "gemini"
                ? "Klucz z aistudio.google.com — zostaje w przeglądarce."
                : "Klucz z platform.openai.com — zostaje w przeglądarce."}
            </p>
          </div>

          <div className="field">
            <label htmlFor="refsInput">
              Referencje motocykla{" "}
              <span className="ref-count">
                {referenceFiles.length}/{MAX_REFERENCES_PER_REQUEST}
              </span>
            </label>
            <div
              className={`dropzone${dragging ? " is-dragging" : ""}${
                referenceFiles.length ? " is-ready" : ""
              }`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                addReferences(e.dataTransfer.files);
              }}
            >
              <input
                id="refsInput"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                onChange={(e) => {
                  addReferences(e.target.files);
                  e.target.value = "";
                }}
              />
              {referenceFiles.length === 0 ? (
                <div className="dropzone-empty">
                  <strong>Upuść lub kliknij — wgraj zdjęcia moto</strong>
                  <span>
                    PNG/JPG/WebP · max {MAX_REFERENCES_PER_REQUEST} · okleiny na
                    początku
                  </span>
                </div>
              ) : (
                <div className="dropzone-ready">
                  <strong>
                    ✓ Wgrano {referenceFiles.length} zdjęć referencyjnych
                  </strong>
                  <span>
                    {formatBytes(
                      referenceFiles.reduce((s, f) => s + f.size, 0)
                    )}{" "}
                    · kliknij miniaturę, żeby usunąć · kliknij strefę, żeby dodać
                    kolejne
                  </span>
                </div>
              )}
            </div>
            {refsNotice ? (
              <p
                className={`refs-banner${
                  referenceFiles.length ? " is-ok" : " is-warn"
                }`}
              >
                {refsNotice}
              </p>
            ) : null}
            {referencePreviews.length > 0 ? (
              <div className="ref-grid" aria-label="Wgrane referencje">
                {referencePreviews.map((url, index) => (
                  <button
                    key={url}
                    type="button"
                    className="ref-thumb"
                    onClick={() => removeReference(index)}
                    title={`${referenceFiles[index]?.name || `ref-${index + 1}`} — kliknij, żeby usunąć`}
                  >
                    <img
                      src={url}
                      alt={
                        referenceFiles[index]?.name ||
                        `Referencja ${index + 1}`
                      }
                    />
                    <span className="ref-badge">{index + 1}</span>
                    <span className="ref-name">
                      {referenceFiles[index]?.name?.slice(0, 18) ||
                        `zdjęcie ${index + 1}`}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="hint refs-missing">
                Brak referencji — bez nich model nie wie, jak wygląda moto.
              </p>
            )}
            {referenceFiles.length > 0 ? (
              <button
                className="btn btn-ghost"
                type="button"
                onClick={clearReferences}
                style={{ marginTop: "0.35rem" }}
              >
                Wyczyść wszystkie ({referenceFiles.length})
              </button>
            ) : null}
            {referenceFiles.length > 0 ? (
              <p className="hint">
                Te miniatury = to, co pójdzie do modelu przy 1. kadrze sesji.
                {sessionResponseId
                  ? " · sesja czatu aktywna (kolejne kadry bez ponownego uploadu)"
                  : ""}
              </p>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor="engine">Silnik</label>
            <select
              id="engine"
              value={engine}
              onChange={(e) => setEngine(e.target.value as Engine)}
            >
              <option value="gemini">Nano Banana 3 (czat Gemini)</option>
              <option value="astra">Astra (czat ChatGPT)</option>
              <option value="direct">Direct images.edit (OpenAI)</option>
            </select>
            <div className="engine-badge" style={{ marginTop: "0.55rem" }}>
              <strong>
                {engine === "gemini"
                  ? "Nano Banana 3"
                  : engine === "astra"
                    ? "Astra czat"
                    : "Direct"}
              </strong>
              <span>
                {engine === "gemini"
                  ? "Interactions API + previous_interaction_id (jak czat Gemini)"
                  : engine === "astra"
                    ? "gpt-6.3-astra · Responses + image_generation"
                    : "images.edit bez czatu"}
              </span>
            </div>
          </div>

          <div className="field">
            <label htmlFor="styleNotes">Wspólny dopisek do promptów</label>
            <textarea
              id="styleNotes"
              value={styleNotes}
              onChange={(e) => setStyleNotes(e.target.value)}
              rows={3}
            />
            <p className="hint">
              Krótki dopisek — nie pisz tu całego briefu (jest już w promptach).
            </p>
          </div>

          <div className="row-2">
            <div className="field">
              <label htmlFor="quality">Jakość</label>
              <select
                id="quality"
                value={quality}
                onChange={(e) => setQuality(e.target.value)}
              >
                <option value="high">high / 2K</option>
                <option value="medium">medium / 1K</option>
                <option value="low">low / 1K</option>
                <option value="xhigh">xhigh / 4K</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="size">Format</label>
              <select
                id="size"
                value={size}
                onChange={(e) => setSize(e.target.value)}
              >
                <option value="1536x1024">~3:2 (aukcja)</option>
                <option value="1024x1536">~2:3 (pion)</option>
                <option value="1024x1024">1:1</option>
              </select>
            </div>
          </div>

          <details
            className="advanced"
            open={showAdvanced}
            onToggle={(e) => setShowAdvanced((e.target as HTMLDetailsElement).open)}
          >
            <summary>Zaawansowane (model)</summary>
            <div className="field">
              <label htmlFor="model">Model</label>
              <select
                id="model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              >
                {engine === "gemini" ? (
                  <>
                    <option value="gemini-nano-banana-3">
                      gemini-nano-banana-3
                    </option>
                    <option value="gemini-3-pro-image-preview">
                      gemini-3-pro-image-preview (Pro)
                    </option>
                    <option value="gemini-2.5-flash-image">
                      gemini-2.5-flash-image
                    </option>
                  </>
                ) : (
                  <>
                    <option value="auto">auto (Astra)</option>
                    <option value="chatgpt-image-latest">chatgpt-image-latest</option>
                    <option value="gpt-image-2.6-sunburst">gpt-image-2.6-sunburst</option>
                    <option value="gpt-image-2.5-sunburst">gpt-image-2.5-sunburst</option>
                  </>
                )}
              </select>
            </div>
          </details>

          <div className="progress-block">
            <div className="progress-meta">
              <span>{runningAll ? "Generowanie sesji…" : "Postęp sesji"}</span>
              <span>
                {doneCount}/{shots.length} · {progress}%
              </span>
            </div>
            <div className="progress-track" aria-hidden>
              <div className="progress-fill" style={{ width: `${progress}%` }} />
            </div>
          </div>

          <button
            className="btn btn-ghost"
            type="button"
            onClick={handleClearResults}
            disabled={busy}
          >
            Wyczyść wyniki
          </button>

          {globalError ? <div className="error-banner">{globalError}</div> : null}
        </aside>

        <section className="workspace">
          <div className="shot-rail" aria-label="12 kadrów">
            {shots.map((shot) => {
              const item = results[shot.id];
              return (
                <button
                  key={shot.id}
                  type="button"
                  className={`shot-chip${selectedId === shot.id ? " is-active" : ""}${
                    item.status === "done" ? " is-done" : ""
                  }${item.status === "running" ? " is-running" : ""}${
                    item.status === "error" ? " is-error" : ""
                  }`}
                  onClick={() => setSelectedId(shot.id)}
                >
                  <span className="shot-num">{String(shot.id).padStart(2, "0")}</span>
                  <span className="shot-label">{shot.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {selected ? (
            <article className="shot-editor">
              <div className="shot-preview">
                {selectedResult?.imageUrl ? (
                  <img src={selectedResult.imageUrl} alt={selected.title} />
                ) : (
                  <div className="shot-placeholder">
                    <span>{String(selected.id).padStart(2, "0")}</span>
                    <p>{selected.title}</p>
                  </div>
                )}
                {selectedResult?.status && selectedResult.status !== "idle" ? (
                  <span className={`status-pill ${selectedResult.status}`}>
                    {selectedResult.status === "queued" && "w kolejce"}
                    {selectedResult.status === "running" && "generuję"}
                    {selectedResult.status === "done" && "gotowe"}
                    {selectedResult.status === "error" && "błąd"}
                  </span>
                ) : null}
              </div>

              <div className="shot-controls">
                <div className="shot-heading">
                  <h2>
                    {String(selected.id).padStart(2, "0")}. {selected.title}
                  </h2>
                  <p>
                    Edytuj prompt i generuj pojedynczo. Po 1. kadrze następne
                    dostają go jako kotwicę tożsamości.
                  </p>
                </div>

                <div className="field">
                  <label htmlFor="shotPrompt">Prompt kadru</label>
                  <textarea
                    id="shotPrompt"
                    className="prompt-box"
                    value={prompts[selected.id] || ""}
                    onChange={(e) => setPrompt(selected.id, e.target.value)}
                    rows={16}
                  />
                </div>

                {selectedResult?.status === "done" ? (
                  <p className="hint engine-meta">
                    Silnik:{" "}
                    <strong>
                      {selectedResult.engine === "gemini"
                        ? "NANO BANANA 3"
                        : selectedResult.engine === "direct"
                          ? "DIRECT"
                          : "ASTRA CZAT"}
                    </strong>
                    {selectedResult.model
                      ? ` · ${selectedResult.model}`
                      : ""}
                    {typeof selectedResult.referencesUsed === "number"
                      ? selectedResult.referencesUsed > 0
                        ? ` · referencje wysłane: ${selectedResult.referencesUsed}`
                        : " · referencje z sesji czatu (bez ponownego uploadu)"
                      : ""}
                  </p>
                ) : null}

                {selectedResult?.error ? (
                  <p className="hint error-text">{selectedResult.error}</p>
                ) : null}

                <div className="shot-actions">
                  <button
                    className="btn btn-primary"
                    type="button"
                    disabled={busy}
                    onClick={() => handleGenerateOne(selected.id, false)}
                  >
                    {selectedResult?.imageUrl
                      ? "Ponów w sesji"
                      : sessionResponseId || lastAnchorUrl
                        ? "Generuj w sesji"
                        : "Generuj ten kadr"}
                  </button>
                  <button
                    className="btn btn-ghost"
                    type="button"
                    disabled={busy}
                    onClick={() => handleGenerateOne(selected.id, true)}
                  >
                    Od zera + referencje
                  </button>
                  <button
                    className="btn btn-ghost"
                    type="button"
                    disabled={!selected.defaultPrompt}
                    onClick={() => resetPrompt(selected.id)}
                  >
                    Przywróć domyślny prompt
                  </button>
                  <button
                    className="btn btn-ghost"
                    type="button"
                    disabled={!selectedResult?.imageUrl}
                    onClick={() => downloadOne(selected)}
                  >
                    Pobierz
                  </button>
                </div>
              </div>
            </article>
          ) : null}

          <div className="result-grid" aria-label="Podgląd sesji">
            {shots.map((shot) => {
              const item = results[shot.id];
              return (
                <button
                  key={`grid-${shot.id}`}
                  type="button"
                  className={`result-card${item.status === "done" ? " is-done" : ""}`}
                  onClick={() => setSelectedId(shot.id)}
                >
                  <div className="result-frame">
                    {item.imageUrl ? (
                      <img src={item.imageUrl} alt={shot.title} />
                    ) : (
                      <span>{String(shot.id).padStart(2, "0")}</span>
                    )}
                  </div>
                  <span>{shot.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
