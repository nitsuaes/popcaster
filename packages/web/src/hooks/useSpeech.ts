import { useCallback, useEffect, useRef, useState } from "react";

type SpeechEndHandler = (id: string) => void;

export interface SpeakOptions {
  rate?: number;
  pitch?: number;
}

/**
 * Thin wrapper around the Web Speech API.
 *
 * Bubbles are "played" by speaking their text — a stand-in for real audio
 * segments until the transcription pipeline exists. If the browser has no
 * speechSynthesis support, `supported` is false and callers should disable
 * playback affordances.
 */
export function useSpeech() {
  const supported =
    typeof window !== "undefined" && "speechSynthesis" in window;

  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const idRef = useRef<string | null>(null);
  const onEndRef = useRef<SpeechEndHandler | null>(null);

  const cancel = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    idRef.current = null;
    setSpeakingId(null);
  }, [supported]);

  const speak = useCallback(
    (id: string, text: string, options?: SpeakOptions) => {
      if (!supported) return;

      // Safe to call even when nothing is queued. resume() works around a
      // Chrome quirk where an utterance after cancel() may never start.
      window.speechSynthesis.cancel();
      window.speechSynthesis.resume();

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = options?.rate ?? 1.05;
      utterance.pitch = options?.pitch ?? 1;

      const voices = window.speechSynthesis.getVoices();
      const preferred = voices.find((v) => v.lang.startsWith("en")) ?? voices[0];
      if (preferred) utterance.voice = preferred;

      idRef.current = id;
      setSpeakingId(id);

      utterance.onend = () => {
        if (idRef.current !== id) return;
        idRef.current = null;
        setSpeakingId(null);
        onEndRef.current?.(id);
      };

      utterance.onerror = (event) => {
        if (idRef.current !== id) return;
        idRef.current = null;
        setSpeakingId(null);
        // Our own cancel() surfaces as "interrupted"; not a completion.
        if (event.error === "interrupted" || event.error === "canceled") return;
        onEndRef.current?.(id);
      };

      window.speechSynthesis.speak(utterance);
    },
    [supported]
  );

  const setOnEnd = useCallback((handler: SpeechEndHandler | null) => {
    onEndRef.current = handler;
  }, []);

  // Warm the async voice list (Chrome populates it after page load) and
  // stop any speech when the component unmounts.
  useEffect(() => {
    if (!supported) return;
    window.speechSynthesis.getVoices();
    return () => window.speechSynthesis.cancel();
  }, [supported]);

  return { supported, speakingId, speak, cancel, setOnEnd };
}
