import { ReactNode, createContext, useContext, useEffect, useState } from "react";
import { CommercialSnapshot, emptyCommercialSnapshot } from "@/lib/commercial";

type CommercialDataSource = "neon" | "demo" | "empty";
type CommercialData = { snapshot: CommercialSnapshot; source: CommercialDataSource; loading: boolean };
const initialData: CommercialData = { snapshot: emptyCommercialSnapshot, source: "empty", loading: true };
const CommercialDataContext = createContext<CommercialData>(initialData);

export function CommercialDataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<CommercialData>(initialData);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/commercial", { cache: "no-store" });
        if (!response.ok) throw new Error("commercial api unavailable");
        const result = await response.json() as { snapshot?: CommercialSnapshot | null; source?: CommercialDataSource };
        if (!active) return;
        setData({
          snapshot: result.snapshot ?? emptyCommercialSnapshot,
          source: result.source ?? "empty",
          loading: false,
        });
      } catch {
        if (active) setData({ snapshot: emptyCommercialSnapshot, source: "empty", loading: false });
      }
    };
    load();
    const timer = window.setInterval(load, 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  return <CommercialDataContext.Provider value={data}>{children}</CommercialDataContext.Provider>;
}

export function useCommercialData() { return useContext(CommercialDataContext); }
