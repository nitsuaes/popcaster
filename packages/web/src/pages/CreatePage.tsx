import { useState, useRef, useCallback, useEffect } from "react";
import type { Bubble, Speaker } from "@popcaster/shared";

type Mode = "upload" | "record";

// Safari's MediaRecorder doesn't support audio/webm — pick a codec the
// browser actually has, falling back to its default if none match.
function pickRecorderMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
  return candidates.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

function extensionForMime(mime: string): string {
  if (mime.includes("mp4")) return "mp4";
  if (mime.includes("ogg")) return "ogg";
  return "webm";
}

export function CreatePage() {
  const [title, setTitle] = useState("");
  const [source, setSource] = useState<"recorded" | "converted" | "imported">("converted");
  const [speakers, setSpeakers] = useState<Speaker[]>([]);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [jobStatus, setJobStatus] = useState<string>("");

  // Transcription settings (persisted in localStorage)
  const [diarizationQuality, setDiarizationQuality] = useState<"fast" | "balanced" | "quality">(
    () => (localStorage.getItem("transcribe:diarization") as any) || "balanced"
  );
  const [topicCount, setTopicCount] = useState<"auto" | "few" | "many">(
    () => (localStorage.getItem("transcribe:topicCount") as any) || "auto"
  );
  const [skipSpeakers, setSkipSpeakers] = useState<string[]>(
    () => JSON.parse(localStorage.getItem("transcribe:skipSpeakers") || "[]")
  );

  useEffect(() => {
    localStorage.setItem("transcribe:diarization", diarizationQuality);
    localStorage.setItem("transcribe:topicCount", topicCount);
    localStorage.setItem("transcribe:skipSpeakers", JSON.stringify(skipSpeakers));
  }, [diarizationQuality, topicCount, skipSpeakers]);
  const [mode, setMode] = useState<Mode>("upload");
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = pickRecorderMime();
      const mediaRecorder = mime
        ? new MediaRecorder(stream, { mimeType: mime })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: mediaRecorder.mimeType || "audio/webm",
        });
        setRecordedBlob(blob);
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start(100); // collect data every 100ms
      setIsRecording(true);
      setRecordingTime(0);
      setRecordedBlob(null);

      timerRef.current = window.setInterval(() => {
        setRecordingTime((t) => t + 1);
      }, 1000);
    } catch (err) {
      console.error("Failed to start recording:", err);
      setJobStatus("Error: Could not access microphone");
    }
  }, []);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  }, [isRecording]);

  const cancelRecording = useCallback(() => {
    stopRecording();
    setRecordedBlob(null);
    setRecordingTime(0);
  }, [stopRecording]);

  const uploadRecording = useCallback(async () => {
    if (!recordedBlob) return;

    const ext = extensionForMime(recordedBlob.type);
    const file = new File([recordedBlob], `recording-${Date.now()}.${ext}`, { type: recordedBlob.type });
    setSource("recorded");
    await uploadAndProcess(file);
  }, [recordedBlob]);

  async function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith("audio/")) {
      await uploadAndProcess(file);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      await uploadAndProcess(file);
    }
  }

  async function uploadAndProcess(file: File) {
    setUploading(true);
    setJobId(null);
    setBubbles([]);
    setJobStatus("Uploading...");

    const formData = new FormData();
    formData.append("file", file);
    formData.append("title", title || file.name.replace(/\.[^.]+$/, ""));
    formData.append("diarization", diarizationQuality);
    formData.append("topicCount", topicCount);
    if (skipSpeakers.length > 0) {
      formData.append("skipSpeakers", JSON.stringify(skipSpeakers));
    }

    try {
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      setJobId(data.jobId);
      setTitle(data.title);
      setJobStatus("Processing...");

      // Poll job status
      let attempts = 0;
      while (attempts < 60) {
        await new Promise((r) => setTimeout(r, 1000));
        const jRes = await fetch(`/api/jobs/${data.jobId}`);
        if (jRes.ok) {
          const job = await jRes.json();
          setJobStatus(job.status === "done" ? "Complete!" : `Processing... (${job.status})`);
          if (job.status === "done") {
            // Fetch the created popcast to get bubbles
            const pRes = await fetch(`/api/popcasts/${job.popcastId}`);
            if (pRes.ok) {
              const popcast = await pRes.json();
              setBubbles(popcast.bubbles);
              setSpeakers(popcast.speakers);
              break;
            }
          } else if (job.status === "error") {
            throw new Error(job.error || "transcription failed");
          }
        }
        attempts++;
      }
    } catch (err) {
      setJobStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title || bubbles.length === 0) return;

    const res = await fetch("/api/popcasts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, source, speakers, bubbles }),
    });

    if (res.ok) {
      const data = await res.json();
      window.location.href = `/popcasts/${data.id}`;
    }
  }

  function formatTime(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }

  return (
    <div className="app">
      <header className="app-header">
        <a href="/" className="btn btn-secondary">← Back</a>
        <h1>Create Popcast</h1>
      </header>

      <main className="app-main">
        <form onSubmit={handleSubmit} className="create-form">
          <div className="form-group">
            <label htmlFor="title">Title</label>
            <input
              id="title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="My awesome popcast"
              required
              disabled={uploading || isRecording}
            />
          </div>

          <div className="form-group">
            <label>Source</label>
            <select value={source} onChange={(e) => setSource(e.target.value as typeof source)} disabled={uploading || isRecording}>
              <option value="recorded">Recorded in browser</option>
              <option value="converted">Converted from audio</option>
              <option value="imported">Imported from podcast</option>
            </select>
          </div>

          {/* Transcription settings */}
          <details className="settings-group">
            <summary>⚙️ Transcription settings</summary>
            <div className="settings-content">
              <div className="form-group">
                <label htmlFor="diarization">Diarization quality</label>
                <select
                  id="diarization"
                  value={diarizationQuality}
                  onChange={(e) => setDiarizationQuality(e.target.value as any)}
                  disabled={uploading || isRecording}
                >
                  <option value="fast">Fast (less accurate, low CPU)</option>
                  <option value="balanced">Balanced (default)</option>
                  <option value="quality">Quality (more accurate, high CPU)</option>
                </select>
                <small>Affects how well the transcriber distinguishes between speakers.</small>
              </div>

              <div className="form-group">
                <label htmlFor="topicCount">Topic extraction</label>
                <select
                  id="topicCount"
                  value={topicCount}
                  onChange={(e) => setTopicCount(e.target.value as any)}
                  disabled={uploading || isRecording}
                >
                  <option value="auto">Auto (heuristic based on length)</option>
                  <option value="few">Few (3–5 topics)</option>
                  <option value="many">Many (6–8 topics)</option>
                </select>
                <small>Cluster bubbles into topics for filtering.</small>
              </div>

              <div className="form-group">
                <label>Skip speakers from transcript</label>
                <small>Leave empty to include all detected speakers.</small>
                <div className="skip-speakers-input">
                  <input
                    type="text"
                    placeholder="e.g. 'Speaker 1', 'Music', 'Background'"
                    disabled={uploading || isRecording}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        const val = (e.target as HTMLInputElement).value.trim();
                        if (val && !skipSpeakers.includes(val)) {
                          setSkipSpeakers([...skipSpeakers, val]);
                          (e.target as HTMLInputElement).value = "";
                        }
                      }
                    }}
                  />
                </div>
                {skipSpeakers.length > 0 && (
                  <div className="skip-speakers-tags">
                    {skipSpeakers.map((s) => (
                      <span key={s} className="skip-speaker-tag">
                        {s}
                        <button
                          type="button"
                          aria-label={`Remove ${s}`}
                          onClick={() => setSkipSpeakers(skipSpeakers.filter((x) => x !== s))}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </details>
          <div className="form-group">
            <label>Input method</label>
            <div className="mode-toggle">
              <button
                type="button"
                className={`btn ${mode === "upload" ? "btn-primary" : "btn-secondary"}`}
                onClick={() => setMode("upload")}
                disabled={isRecording || uploading}
              >
                📁 Upload file
              </button>
              <button
                type="button"
                className={`btn ${mode === "record" ? "btn-primary" : "btn-secondary"}`}
                onClick={() => setMode("record")}
                disabled={isRecording || uploading}
              >
                🎙️ Record
              </button>
            </div>
          </div>

          {/* Upload mode */}
          {mode === "upload" && (
            <div
              className={`drop-zone ${dragOver ? "drag-over" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
            >
              <p>{uploading ? "Uploading..." : "Drop an audio file here, or click to upload"}</p>
              <input
                type="file"
                accept="audio/*"
                style={{ display: "none" }}
                id="audio-upload"
                disabled={uploading}
                onChange={handleFileSelect}
              />
              {!uploading && <label htmlFor="audio-upload" className="btn btn-secondary">Choose File</label>}
            </div>
          )}

          {/* Record mode */}
          {mode === "record" && (
            <div className="record-zone">
              {!isRecording && !recordedBlob && (
                <>
                  <p>Click to start recording</p>
                  <button type="button" className="btn btn-primary record-btn" onClick={startRecording}>
                    🔴 Start Recording
                  </button>
                </>
              )}

              {isRecording && (
                <>
                  <div className="recording-indicator">
                    <span className="recording-dot" />
                    <span className="recording-time">{formatTime(recordingTime)}</span>
                  </div>
                  <p>Recording... click stop when done</p>
                  <button type="button" className="btn btn-secondary" onClick={stopRecording}>
                    ⏹️ Stop Recording
                  </button>
                </>
              )}

              {recordedBlob && !isRecording && (
                <>
                  <p>Recording complete ({formatTime(recordingTime)})</p>
                  <audio controls src={URL.createObjectURL(recordedBlob)} className="recording-preview" />
                  <div className="record-actions">
                    <button type="button" className="btn btn-primary" onClick={uploadRecording} disabled={uploading}>
                      {uploading ? "Processing..." : "✓ Use Recording"}
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={cancelRecording} disabled={uploading}>
                      ✗ Discard
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {jobId && (
            <div className="form-group">
              <label>Transcription Status</label>
              <p style={{ color: jobStatus.includes("Error") ? "#ef4444" : "#94a3b8" }}>{jobStatus}</p>
            </div>
          )}

          {/* Bubbles preview (populated after transcription) */}
          {bubbles.length > 0 && (
            <div className="bubbles-preview">
              <h3>Bubbles ({bubbles.length})</h3>
              {bubbles.map((b) => (
                <div key={b.id} className="bubble-preview-item">
                  <span className="bubble-speaker">{b.speakerId}</span>
                  <span className="bubble-text">{b.text.slice(0, 80)}...</span>
                </div>
              ))}
            </div>
          )}

          <button type="submit" className="btn btn-primary" disabled={!title || bubbles.length === 0 || uploading}>
            Save Popcast
          </button>
        </form>
      </main>
    </div>
  );
}
