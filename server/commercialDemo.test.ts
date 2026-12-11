import { describe, expect, it } from "vitest";
import { createCommercialDemoSnapshot } from "./commercialDemo";

describe("commercial demo snapshot", () => {
  it("provides complete commercial data for every TV screen", () => {
    const snapshot = createCommercialDemoSnapshot();

    expect(snapshot.summaries.map((item) => item.channel)).toEqual(["Varejo", "Atacado"]);
    expect(snapshot.sellers.some((seller) => seller.sellerType === "Interno")).toBe(true);
    expect(snapshot.sellers.some((seller) => seller.sellerType === "Representante")).toBe(true);
    expect(snapshot.monthly).toHaveLength(12);
    expect(snapshot.regions.every((region) => region.share > 0 && region.potential > region.sales)).toBe(true);
  });
});
