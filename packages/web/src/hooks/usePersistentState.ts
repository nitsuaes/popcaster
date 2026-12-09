import { useCallback, useEffect, useRef, useState } from "react";

/**
 * useState backed by localStorage. Values are JSON-serialized, so keep them
 * plain data (no Sets, Maps, or Dates).
 */
export function usePersistentState<T>(key: string, initialValue: T) {
  const initialRef = useRef(initialValue);

  const read = useCallback((): T => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initialRef.current;
    } catch {
      return initialRef.current;
    }
  }, [key]);

  const [value, setValue] = useState<T>(read);

  // Reload from storage when the key changes (e.g. switching popcasts).
  useEffect(() => {
    setValue(read());
  }, [read]);

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage unavailable or full — keep working from memory.
    }
  }, [key, value]);

  return [value, setValue] as const;
}
