import { useEffect, useMemo, useRef, useState } from "react";
import JSZip from "jszip";
import { saveAs } from "file-saver";
import { fetchShots, generateShot, MAX_REFERENCES_PER_REQUEST } from "./api";
import {
  FALLBACK_SHOTS,
  type ShotMeta,
  type ShotResult,
} from "./shots";

const STORAGE_KEY = "moto-gemini-key";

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
    "Sesja aukcyjna: białe tło #FFFFFF, studio, fotorealizm. Okleiny i napisy 1:1 z referencji (bez zniekształceń i wymyślonych liter). Nie poprawiaj uszkodzeń."
  );
  const [model, setModel] = useState("gemini-3-pro-image");
  const [thinkingLevel, setThinkingLevel] = useState("high");
  const [aspectRatio, setAspectRatio] = useState("4:3");
  const [imageSize, setImageSize] = useState("2K");
  const [sessionInteractionId, setSessionInteractionId] = useState<string | null>(
    null
  );
  const sessionIdRef = useRef<string | null>(null);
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
    sessionIdRef.current = sessionInteractionId;
  }, [sessionInteractionId]);

  useEffect(() => {
    let cancelled = false;
    fetchShots()
      .then((list) => {
        if (cancelled || !list?.length) return;
        setShots(list);
        setPrompts((prev) => {
          const next = { ...prev };
          for (const shot of list) {
            if (!next[shot.id]) next[shot.id] = shot.defaultPrompt;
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
    const merged = [...referenceFiles, ...incoming].slice(0, 30);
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
    if (!apiKey.trim()) throw new Error("Wklej klucz Gemini API.");
    if (!referenceFiles.length) {
      throw new Error("Wgraj zdjęcia referencyjne motocykla.");
    }

    const forceFresh = Boolean(opts?.forceFresh);
    const previousInteractionId =
      !forceFresh && sessionIdRef.current ? sessionIdRef.current : undefined;

    patchResult(shotId, { status: "running", error: undefined });
    setActiveId(shotId);

    const data = await generateShot(
      {
        shotId,
        apiKey: apiKey.trim(),
        styleNotes,
        customPrompt: prompts[shotId] || "",
        model,
        thinkingLevel,
        aspectRatio,
        imageSize,
        referenceFiles,
        previousInteractionId,
      },
      signal
    );

    if (data.interactionId) {
      sessionIdRef.current = data.interactionId;
      setSessionInteractionId(data.interactionId);
    }

    const url = `data:${data.mimeType};base64,${data.imageBase64}`;
    patchResult(shotId, {
      status: "done",
      imageUrl: url,
      error: undefined,
      prompt: data.prompt,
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
      setGlobalError("Wklej klucz Gemini API.");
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
    // Nowa sesja łańcuchowa — jak czat Gemini: 1. kadr z referencjami, kolejne lekkie.
    sessionIdRef.current = null;
    setSessionInteractionId(null);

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
          // Krótka przerwa między kadrami — mniej Failed to fetch.
          await new Promise((r) => setTimeout(r, 800));
        } catch (error) {
          if ((error as Error).name === "AbortError") break;
          const message = (error as Error).message || "Błąd generowania";
          patchResult(shot.id, { status: "error", error: message });
          setGlobalError(`Kadr ${shot.id}: ${message}`);
          break; // stop on first failure so chain stays consistent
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
    sessionIdRef.current = null;
    setSessionInteractionId(null);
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
          <p className="brand-kicker">Nano Banana Pro · Gemini</p>
          <h1>Moto Auction Studio</h1>
          <p>
            Generuj kadry pojedynczo jak w czacie Gemini: pierwszy z referencjami,
            kolejne w tej samej sesji — ostrzejsze napisy i okleiny.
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
            <label htmlFor="apiKey">Klucz Gemini API</label>
            <input
              id="apiKey"
              type="password"
              autoComplete="off"
              placeholder="AIza..."
              value={apiKey}
              onChange={(e) => persistKey(e.target.value)}
            />
            <p className="hint">
              Paid Tier z AI Studio. Klucz zostaje w przeglądarce i idzie tylko
              do lokalnego serwera.
            </p>
          </div>

          <div className="field">
            <label>Referencje motocykla (do 30)</label>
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
                <span>Na 1. kadr: max 8 najlepszych (okleiny/napisy z bliska)</span>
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
                Pierwszy kadr bierze max {MAX_REFERENCES_PER_REQUEST} pierwszych
                zdjęć (ustaw te z napisami/okleinami na początku). Kolejne kadry
                idą łańcuchem sesji bez ponownego uploadu
                {sessionInteractionId ? " · sesja aktywna" : ""}.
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
            <label htmlFor="model">Model</label>
            <select
              id="model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
            >
              <option value="gemini-3-pro-image">
                gemini-3-pro-image (napisy / Pro)
              </option>
              <option value="gemini-nano-banana-3">nano-banana-3</option>
              <option value="gemini-nano-banana-2.1">nano-banana-2.1</option>
            </select>
          </div>

          <div className="row-2">
            <div className="field">
              <label htmlFor="thinking">Thinking</label>
              <select
                id="thinking"
                value={thinkingLevel}
                onChange={(e) => setThinkingLevel(e.target.value)}
              >
                <option value="high">high</option>
                <option value="medium">medium</option>
                <option value="minimal">minimal</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="aspect">Proporcje</label>
              <select
                id="aspect"
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value)}
              >
                <option value="4:3">4:3</option>
                <option value="3:2">3:2</option>
                <option value="16:9">16:9</option>
                <option value="1:1">1:1</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="size">Rozdzielczość</label>
            <select
              id="size"
              value={imageSize}
              onChange={(e) => setImageSize(e.target.value)}
            >
              <option value="1K">1K (~0.03 USD/zdj.)</option>
              <option value="2K">2K (~0.05 USD/zdj.)</option>
              <option value="4K">4K (~0.11 USD/zdj.)</option>
            </select>
          </div>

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
                    Edytuj prompt tego kadru przed generowaniem. Każde zdjęcie
                    lecimy osobno.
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
                      : sessionInteractionId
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
