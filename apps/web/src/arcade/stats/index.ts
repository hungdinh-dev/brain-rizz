// Thống kê Arcade theo tài khoản (CR-029, ADR 0020 mục 3).
// Import file này không tải supabase-js: thư viện chỉ tải khi máy đã có phiên và gọi một hàm API.

export { claimArcadePlay } from "./play-once";
export {
  ARCADE_ID_PATTERN,
  ARCADE_MAX_TIME_MS,
  ARCADE_MIN_TIME_MS,
  type ArcadeLevelStats,
  type ArcadeMyStats,
  emptyMyStats,
  mergeStatsIntoSave,
  parseMyStats,
  type SolvedSave,
} from "./stats";
export {
  fetchArcadeMyStats,
  recordArcadePlay,
  recordArcadeSolve,
  resetArcadeStatsAvailability,
} from "./stats-api";
