import { useEffect, useState } from "react";

export function useAutoSave<T>(key: string, initialValue: T) {
  const [value, setValue] = useState<T>(() => {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : initialValue;
  });

  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value));
  }, [key, value]);

  const clearDraft = () => {
    localStorage.removeItem(key);
    setValue(initialValue);
  };

  return [value, setValue, clearDraft] as const;
}