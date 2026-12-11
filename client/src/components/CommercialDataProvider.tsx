import { ReactNode, createContext, useContext, useEffect, useState } from "react";
import { CommercialSnapshot, emptyCommercialSnapshot } from "@/lib/commercial";

type CommercialData = { snapshot: CommercialSnapshot; source: "neon" | "empty"; loading: boolean };
const initialData: CommercialData = { snapshot: emptyCommercialSnapshot, source: "empty", loading: true };
const CommercialDataContext = createContext<CommercialData>(initialData);

export function CommercialDataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<CommercialData>(initialData);

  useEffect(() => {
    let active = true;
    fetch("/api/commercial")
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("commercial api unavailable")))
      .then((result: { snapshot?: CommercialSnapshot | null }) => {
        if (!active) return;
        setData({ snapshot: result.snapshot ?? emptyCommercialSnapshot, source: result.snapshot ? "neon" : "empty", loading: false });
      })
      .catch(() => { if (active) setData({ snapshot: emptyCommercialSnapshot, source: "empty", loading: false }); });
    return () => { active = false; };
  }, []);

  return <CommercialDataContext.Provider value={data}>{children}</CommercialDataContext.Provider>;
}

export function useCommercialData() { return useContext(CommercialDataContext); }
