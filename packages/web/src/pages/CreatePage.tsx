import { useState } from "react";
import type { Bubble, Speaker } from "@popcaster/shared";

export function CreatePage() {
  const [title, setTitle] = useState("");
  const [source, setSource] = useState<"recorded" | "converted" | "imported">("converted");
  const [speakers, setSpeakers] = useState<Speaker[]>([]);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [jobStatus, setJobStatus] = useState<string>("");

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
              disabled={uploading}
            />
          </div>

          <div className="form-group">
            <label>Source</label>
            <select value={source} onChange={(e) => setSource(e.target.value as typeof source)}>
              <option value="recorded">Recorded in browser</option>
              <option value="converted">Converted from audio</option>
              <option value="imported">Imported from podcast</option>
            </select>
          </div>

          {/* Drop zone for audio files */}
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
