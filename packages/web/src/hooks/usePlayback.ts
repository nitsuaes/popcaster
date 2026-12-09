import { useCallback, useEffect, useRef, useState } from "react";

type PlaybackEndHandler = (id: string) => void;

export interface PlaybackOptions {
  rate?: number;
  pitch?: number;
}

export interface BubbleTiming {
  startOffsetMs: number;
  durationMs: number;
}

/**
 * Unified playback hook: prefers original audio slices when available,
 * falls back to Web Speech API TTS.
 *
 * When `audioUrl` is provided, fetches audio slices from the API and plays
 * them via HTMLAudioElement. Otherwise uses speechSynthesis.
 */
export function usePlayback(audioUrl?: string | null) {
  const hasOriginalAudio = !!audioUrl;
  const ttsSupported =
    typeof window !== "undefined" && "speechSynthesis" in window;
  const supported = hasOriginalAudio || ttsSupported;

  const [playingId, setPlayingId] = useState<string | null>(null);
  const [activeSource, setActiveSource] = useState<"original" | "tts" | null>(null);
  const idRef = useRef<string | null>(null);
  const onEndRef = useRef<PlaybackEndHandler | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const cancel = useCallback(() => {
    // Stop TTS
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    // Stop audio element
    if (audioRef.current) {
      audioRef.current.pause();
      URL.revokeObjectURL(audioRef.current.src);
      audioRef.current = null;
    }
    idRef.current = null;
    setPlayingId(null);
    setActiveSource(null);
  }, [ttsSupported]);

  const playAudioSlice = useCallback(
    async (id: string, timing: BubbleTiming, popcastId: string) => {
      if (!audioUrl) return false;

      try {
        const url = `/api/popcasts/${popcastId}/audio/slice?start=${timing.startOffsetMs}&duration=${timing.durationMs}`;
        const response = await fetch(url);
        if (!response.ok) {
          console.warn(`Audio slice fetch failed: ${response.status}`);
          return false;
        }

        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);

        // Stop any currently playing audio
        if (audioRef.current) {
          audioRef.current.pause();
          URL.revokeObjectURL(audioRef.current.src);
        }

        const audio = new Audio(objectUrl);
        audioRef.current = audio;
        idRef.current = id;
        setPlayingId(id);
        setActiveSource("original");

        audio.onended = () => {
          if (idRef.current !== id) return;
          URL.revokeObjectURL(objectUrl);
          audioRef.current = null;
          idRef.current = null;
          setPlayingId(null);
          setActiveSource(null);
          onEndRef.current?.(id);
        };

        audio.onerror = () => {
          if (idRef.current !== id) return;
          URL.revokeObjectURL(objectUrl);
          audioRef.current = null;
          idRef.current = null;
          setPlayingId(null);
          setActiveSource(null);
          onEndRef.current?.(id);
        };

        await audio.play();
        return true;
      } catch (err) {
        console.warn("Audio playback failed, will fall back to TTS:", err);
        return false;
      }
    },
    [audioUrl]
  );

  const speakTTS = useCallback(
    (id: string, text: string, options?: PlaybackOptions) => {
      if (!ttsSupported) return;

      window.speechSynthesis.cancel();
      window.speechSynthesis.resume();

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = options?.rate ?? 1.05;
      utterance.pitch = options?.pitch ?? 1;

      const voices = window.speechSynthesis.getVoices();
      const preferred = voices.find((v) => v.lang.startsWith("en")) ?? voices[0];
      if (preferred) utterance.voice = preferred;

      idRef.current = id;
      setPlayingId(id);
      setActiveSource("tts");

      utterance.onend = () => {
        if (idRef.current !== id) return;
        idRef.current = null;
        setPlayingId(null);
        setActiveSource(null);
        onEndRef.current?.(id);
      };

      utterance.onerror = (event) => {
        if (idRef.current !== id) return;
        idRef.current = null;
        setPlayingId(null);
        setActiveSource(null);
        if (event.error === "interrupted" || event.error === "canceled") return;
        onEndRef.current?.(id);
      };

      window.speechSynthesis.speak(utterance);
    },
    [ttsSupported]
  );

  const play = useCallback(
    async (
      id: string,
      text: string,
      timing: BubbleTiming,
      popcastId: string,
      options?: PlaybackOptions
    ) => {
      // Try original audio first
      if (hasOriginalAudio) {
        const success = await playAudioSlice(id, timing, popcastId);
        if (success) return;
      }
      // Fall back to TTS
      speakTTS(id, text, options);
    },
    [hasOriginalAudio, playAudioSlice, speakTTS]
  );

  const setOnEnd = useCallback((handler: PlaybackEndHandler | null) => {
    onEndRef.current = handler;
  }, []);

  // Warm the async voice list and cleanup on unmount
  useEffect(() => {
    if (ttsSupported) {
      window.speechSynthesis.getVoices();
    }
    return () => {
      if (ttsSupported) window.speechSynthesis.cancel();
      if (audioRef.current) {
        audioRef.current.pause();
        URL.revokeObjectURL(audioRef.current.src);
      }
    };
  }, [ttsSupported]);

  return { supported, playingId, activeSource, play, cancel, setOnEnd, hasOriginalAudio };
}
