import {
  DEFAULT_EXIT_FT,
  DEFAULT_HOP_FT,
  DEFAULT_MAL_PCT,
  SAVE_KEY,
  isLight,
  isPadId,
  isRide,
} from "./constants";
import { cleanGoals, cleanLog } from "./logbook";
import type { Save } from "./types";

export function defaultSave(): Save {
  return {
    v: 1,
    bestM: null,
    bestScore: null,
    jumps: 0,
    rides: 0,
    altitudeFt: DEFAULT_EXIT_FT,
    hopFt: DEFAULT_HOP_FT,
    malPct: DEFAULT_MAL_PCT,
    light: "golden",
    detail: "auto",
    ride: "plane",
    roof: "southloop",
    suit: "rig",
    rings: false,
    log: [],
    goals: {},
  };
}

export function loadSave(): Save {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw) as Partial<Save>;
    if (!parsed || parsed.v !== 1) return defaultSave();
    const base = defaultSave();
    return {
      v: 1,
      bestM: typeof parsed.bestM === "number" ? parsed.bestM : null,
      bestScore: typeof parsed.bestScore === "number" ? parsed.bestScore : null,
      jumps: typeof parsed.jumps === "number" ? parsed.jumps : 0,
      rides: typeof parsed.rides === "number" ? parsed.rides : 0,
      altitudeFt: typeof parsed.altitudeFt === "number" ? parsed.altitudeFt : base.altitudeFt,
      hopFt: typeof parsed.hopFt === "number" ? parsed.hopFt : base.hopFt,
      malPct: typeof parsed.malPct === "number" ? parsed.malPct : base.malPct,
      detail: parsed.detail === "high" || parsed.detail === "lite" ? parsed.detail : "auto",
      light: isLight(parsed.light) ? parsed.light : base.light,
      ride: isRide(parsed.ride) ? parsed.ride : base.ride,
      roof: isPadId(parsed.roof) ? parsed.roof : base.roof,
      suit: parsed.suit === "wing" ? "wing" : "rig",
      rings: parsed.rings === true,
      log: cleanLog(parsed.log),
      goals: cleanGoals(parsed.goals),
    };
  } catch {
    return defaultSave();
  }
}

export function writeSave(save: Save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    /* private mode */
  }
}
