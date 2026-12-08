import {useEffect, useRef, useState} from "react";
import {validateData} from "./model";
import type {StoredData} from "./model";

const key = "rabgo-projects-v1";
const empty: StoredData = {version: 1, projects: []};

export function useDrafts() {
  const [initial] = useState(() => {
    try {
      const stored = localStorage.getItem(key);
      return {data: stored ? validateData(JSON.parse(stored)) : empty, error: ""};
    } catch {
      return {data: empty, error: "Draft lama tidak dapat dibaca. Perubahan sesi ini tidak akan menimpa penyimpanan lama. Unduh file RABGo untuk menyimpan proyek."};
    }
  });
  const [data, setData] = useState(initial.data);
  const [status, setStatus] = useState(initial.error || "Tersimpan di perangkat");
  const latest = useRef(data);
  const persisted = useRef(data);
  function update(change: (current: StoredData) => StoredData) {
    latest.current = change(latest.current);
    setData(latest.current);
    setStatus(initial.error || "Menyimpan perubahan…");
  }
  useEffect(() => {
    if (initial.error) return;
    function save() {
      if (latest.current === persisted.current) return;
      try {
        localStorage.setItem(key, JSON.stringify(latest.current));
        persisted.current = latest.current;
        setStatus("Tersimpan di perangkat");
      } catch {
        setStatus("Gagal menyimpan draft. Unduh file RABGo untuk mencadangkan perubahan.");
      }
    }
    const timer = window.setTimeout(save, 350);
    function onVisibility() {
      if (document.visibilityState === "hidden") save();
    }
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [data, initial.error]);
  return {data, update, status, error: initial.error};
}
