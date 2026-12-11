import { ReactNode, createContext, useContext, useEffect, useState } from "react";
import { CommercialSnapshot, commercialSnapshot as fallbackSnapshot } from "@/lib/commercial";

type CommercialData = { snapshot: CommercialSnapshot; source: "neon" | "local"; loading: boolean };
const CommercialDataContext = createContext<CommercialData>({ snapshot: fallbackSnapshot, source: "local", loading: true });

export function CommercialDataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<CommercialData>({ snapshot: fallbackSnapshot, source: "local", loading: true });

  useEffect(() => {
    let active = true;
    fetch("/api/commercial")
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("commercial api unavailable")))
      .then((result: { snapshot?: CommercialSnapshot | null; source?: "neon" | "local" }) => {
        if (!active) return;
        setData({ snapshot: result.snapshot ?? fallbackSnapshot, source: result.snapshot ? "neon" : "local", loading: false });
      })
      .catch(() => { if (active) setData({ snapshot: fallbackSnapshot, source: "local", loading: false }); });
    return () => { active = false; };
  }, []);

  return <CommercialDataContext.Provider value={data}>{children}</CommercialDataContext.Provider>;
}

export function useCommercialData() { return useContext(CommercialDataContext); }
