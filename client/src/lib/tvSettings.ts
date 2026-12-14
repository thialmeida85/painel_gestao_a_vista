export const tvSettingsKey = "painelgestao:tv-durations";
export const tvStageWidth = 1920;
export const tvStageHeight = 1080;
export const tvSettingsEvent = "painelgestao:tv-settings";
export const tvSpeedKey = "painelgestao:tv-speed";
export const tvPausedKey = "painelgestao:tv-paused-slides";
export type TvSettings = { durations: Record<string, number>; speed: number; pausedSlides: string[] };
export type TvCounts = { internal?: number; retail?: number; representatives?: number; regions?: number };

export const tvSchedule = [
  { href: "/", label: "Visão executiva", duration: 18 },
  { href: "/ranking", label: "Atacado · vendedores internos", duration: 14 },
  { href: "/ranking/varejo", label: "Varejo · ranking completo", duration: 14 },
  { href: "/ranking/representantes", label: "Representantes · página 1", duration: 14 },
  { href: "/historico", label: "Histórico mensal", duration: 18 },
  { href: "/historico/share", label: "Market share · página 1", duration: 16 },
];

export function normalizeDuration(value: unknown, fallback: number) {
  const duration = Number(value);
  return Number.isFinite(duration) ? Math.min(120, Math.max(5, Math.round(duration) || 5)) : fallback;
}

export function normalizeSpeed(value: unknown) {
  const speed = Number(value);
  if (!Number.isFinite(speed) || speed <= 0) return 1;
  return Math.min(3, Math.max(0.25, Math.round(speed * 100) / 100));
}

export function buildTvSchedule(counts: TvCounts = {}) {
  const paged = (base: string, label: string, count = 0, duration = 14) => {
    const pages = Math.max(1, Math.ceil((Number(count) || 0) / 8));
    return Array.from({ length: pages }, (_, index) => ({
      href: index === 0 ? base : `${base}/${index + 1}`,
      label: pages > 1 ? `${label} · página ${index + 1}` : label,
      duration,
    }));
  };
  return [
    { href: "/", label: "Visão executiva", duration: 18 },
    ...paged("/ranking", "Atacado · vendedores internos", counts.internal, 14),
    ...paged("/ranking/varejo", "Varejo · ranking completo", counts.retail, 14),
    ...paged("/ranking/representantes", "Representantes", counts.representatives, 14),
    { href: "/historico", label: "Histórico mensal", duration: 18 },
    ...paged("/historico/share", "Market share", counts.regions, 16),
  ];
}

export function isKnownTvHref(href: string) {
  return (
    href === "/" ||
    href === "/historico" ||
    href === "/historico/share" ||
    href === "/ranking" ||
    href === "/ranking/varejo" ||
    href === "/ranking/representantes" ||
    /^\/ranking\/\d+$/.test(href) ||
    /^\/ranking\/varejo\/\d+$/.test(href) ||
    /^\/ranking\/representantes\/\d+$/.test(href) ||
    /^\/historico\/share\/\d+$/.test(href)
  );
}

export function normalizeTvSettings(input: unknown, counts: TvCounts = {}): TvSettings {
  const source = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const storedDurations =
    source.durations && typeof source.durations === "object" ? (source.durations as Record<string, unknown>) : {};
  const schedule = buildTvSchedule(counts);
  const scheduleHrefs = new Set(schedule.map((slide) => slide.href));
  const durations: Record<string, number> = {};
  for (const [href, value] of Object.entries(storedDurations)) {
    if (!scheduleHrefs.has(href) && isKnownTvHref(href)) durations[href] = normalizeDuration(value, 14);
  }
  for (const slide of schedule) {
    durations[slide.href] = normalizeDuration(storedDurations[slide.href], slide.duration);
  }
  const pausedSlides = Array.isArray(source.pausedSlides)
    ? [...new Set(source.pausedSlides.filter((href): href is string => typeof href === "string" && isKnownTvHref(href)))]
    : [];
  return { durations, speed: normalizeSpeed(source.speed), pausedSlides };
}

export function readLocalTvSettings(counts: TvCounts = {}): TvSettings {
  if (typeof window === "undefined") return normalizeTvSettings({}, counts);
  try {
    const raw = window.localStorage.getItem(tvSettingsKey);
    const parsed = raw ? JSON.parse(raw) : {};
    const settings =
      parsed && typeof parsed === "object" && "durations" in parsed
        ? parsed
        : {
            durations: parsed,
            speed: window.localStorage.getItem(tvSpeedKey),
            pausedSlides: JSON.parse(window.localStorage.getItem(tvPausedKey) || "[]"),
          };
    return normalizeTvSettings(settings, counts);
  } catch {
    return normalizeTvSettings({}, counts);
  }
}

export function readTvSchedule(counts: TvCounts = {}, settings?: TvSettings) {
  const resolved = settings ?? readLocalTvSettings(counts);
  return buildTvSchedule(counts).map((slide) => ({
    ...slide,
    duration: resolved.durations[slide.href] ?? slide.duration,
  }));
}
