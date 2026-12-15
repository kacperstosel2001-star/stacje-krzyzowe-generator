import { useEffect, useMemo, useRef, useState } from "react";
import JSZip from "jszip";
import { saveAs } from "file-saver";
import { dataUrlToFile, fetchShots, generateShot, MAX_REFERENCES_PER_REQUEST } from "./api";
import {
  FALLBACK_SHOTS,
  type ShotMeta,
  type ShotResult,
} from "./shots";

const STORAGE_KEY = "moto-openai-key";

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
  const [apiKey, setApiKey] = useState(
    () => localStorage.getItem(STORAGE_KEY) || ""
  );
  const [styleNotes, setStyleNotes] = useState(
    "Auction studio photo on pure white #FFFFFF. Photoreal camera, not CGI. Copy every decal and letter 1:1 from references — no warped/gibberish text. Do not repair damage. Same bike only."
  );
  // Always Astra chat (like ChatGPT). Direct + brush override are emergency-only.
  const [engine, setEngine] = useState<"astra" | "direct">("astra");
  const [director] = useState("gpt-6.3-astra");
  const [model, setModel] = useState("auto");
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

  function persistKey(value: string) {
    setApiKey(value);
    if (value.trim()) localStorage.setItem(STORAGE_KEY, value.trim());
    else localStorage.removeItem(STORAGE_KEY);
  }

  function addReferences(files: FileList | File[] | null) {
    if (!files) return;
    const incoming = Array.from(files).filter((f) =>
      /^image\/(png|jpeg|jpg|webp)$/i.test(f.type)
    );
    if (!incoming.length) return;
    const merged = [...referenceFiles, ...incoming].slice(0, MAX_REFERENCES_PER_REQUEST);
    for (const url of referencePreviews) URL.revokeObjectURL(url);
    setReferenceFiles(merged);
    setReferencePreviews(merged.map((f) => URL.createObjectURL(f)));
  }

  function removeReference(index: number) {
    const nextFiles = referenceFiles.filter((_, i) => i !== index);
    for (const url of referencePreviews) URL.revokeObjectURL(url);
    setReferenceFiles(nextFiles);
    setReferencePreviews(nextFiles.map((f) => URL.createObjectURL(f)));
  }

  function clearReferences() {
    for (const url of referencePreviews) URL.revokeObjectURL(url);
    setReferenceFiles([]);
    setReferencePreviews([]);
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
    if (!apiKey.trim()) throw new Error("Wklej klucz OpenAI API.");
    if (!referenceFiles.length) {
      throw new Error("Wgraj zdjęcia referencyjne motocykla.");
    }

    const forceFresh = Boolean(opts?.forceFresh);
    let anchorFile: File | null = null;
    let previousResponseId: string | undefined;
    if (!forceFresh) {
      if (engine === "astra" && sessionResponseRef.current) {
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
      setGlobalError("Wklej klucz OpenAI API.");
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
          <p className="brand-kicker">Silnik: GPT-6.3 Astra · czat</p>
          <h1>Moto Auction Studio</h1>
          <p>
            Jak w ChatGPT: rozmawiasz z Astrą w jednej sesji Responses — bez
            pinowania sunburst/flare. Astra sama woła image_generation.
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
              Klucz z platform.openai.com. Zostaje w przeglądarce i idzie tylko
              do lokalnego serwera.
            </p>
          </div>

          <div className="field">
            <label>Referencje motocykla (do 16)</label>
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
                addReferences(e.dataTransfer.files);
              }}
            >
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                onChange={(e) => {
                  addReferences(e.target.files);
                  e.target.value = "";
                }}
              />
              <div className="dropzone-empty">
                <strong>Upuść zdjęcia tego samego moto</strong>
                <span>Ustaw na początku zdjęcia z okleinami/napisami (max 16)</span>
              </div>
            </div>
            {referencePreviews.length > 0 ? (
              <div className="ref-grid">
                {referencePreviews.map((url, index) => (
                  <button
                    key={url}
                    type="button"
                    className="ref-thumb"
                    onClick={() => removeReference(index)}
                    title="Usuń"
                  >
                    <img src={url} alt={`Referencja ${index + 1}`} />
                  </button>
                ))}
              </div>
            ) : null}
            {referenceFiles.length > 0 ? (
              <button
                className="btn btn-ghost"
                type="button"
                onClick={clearReferences}
                style={{ marginTop: "0.35rem" }}
              >
                Wyczyść referencje ({referenceFiles.length})
              </button>
            ) : null}
            {referenceFiles.length > 0 ? (
              <p className="hint">
                Max {MAX_REFERENCES_PER_REQUEST} zdjęć. W trybie Astra kolejne
                kadry idą w sesji Responses
                {sessionResponseId ? " · sesja aktywna" : lastAnchorUrl ? " · kotwica aktywna" : ""}.
              </p>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor="styleNotes">Wspólny dopisek do promptów</label>
            <textarea
              id="styleNotes"
              value={styleNotes}
              onChange={(e) => setStyleNotes(e.target.value)}
              rows={4}
            />
            <p className="hint">
              Dopisek doklejany do promptu każdego kadru (także po Twojej edycji).
            </p>
          </div>

          <div className="field">
            <label>Silnik</label>
            <div className="engine-badge">
              <strong>Astra jako czat</strong>
              <span>gpt-6.3-astra · Responses · bez pinowanego sunburst</span>
            </div>
            <p className="hint">
              Dokładnie jak ChatGPT: Astra prowadzi rozmowę i sama generuje
              zdjęcie. Nie wybieramy osobnego „pędzla” sunburst.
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
                <option value="high">high</option>
                <option value="medium">medium</option>
                <option value="low">low</option>
                <option value="auto">auto</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="size">Format</label>
              <select
                id="size"
                value={size}
                onChange={(e) => setSize(e.target.value)}
              >
                <option value="1536x1024">1536×1024 (~3:2)</option>
                <option value="1024x1536">1024×1536 (pion)</option>
                <option value="1024x1024">1024×1024</option>
              </select>
            </div>
          </div>

          <details
            className="advanced"
            open={showAdvanced}
            onToggle={(e) => setShowAdvanced((e.target as HTMLDetailsElement).open)}
          >
            <summary>Zaawansowane (awaryjne)</summary>
            <div className="field">
              <label htmlFor="engine">Tryb awaryjny</label>
              <select
                id="engine"
                value={engine}
                onChange={(e) => setEngine(e.target.value as "astra" | "direct")}
              >
                <option value="astra">Astra (domyślnie)</option>
                <option value="direct">Direct images.edit — bez Astry</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="model">Nadpisz pędzel (zwykle zostaw auto)</label>
              <select
                id="model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              >
                <option value="auto">auto — jak ChatGPT (zalecane)</option>
                <option value="chatgpt-image-latest">chatgpt-image-latest</option>
                <option value="gpt-image-2.6-sunburst">gpt-image-2.6-sunburst</option>
                <option value="gpt-image-2.6-flare">gpt-image-2.6-flare</option>
                <option value="gpt-image-2.5-sunburst">gpt-image-2.5-sunburst</option>
                <option value="gpt-image-2.5-flare">gpt-image-2.5-flare</option>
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
                      {selectedResult.engine === "direct"
                        ? "DIRECT"
                        : "ASTRA CZAT"}
                    </strong>
                    {selectedResult.director
                      ? ` · ${selectedResult.director}`
                      : ""}
                    {selectedResult.model && selectedResult.model !== "auto"
                      ? ` · pędzel ${selectedResult.model}`
                      : " · pędzel auto"}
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
