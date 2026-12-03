import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyMyStats } from "./stats";

/**
 * Gọi RPC thống kê Arcade (CR-029). Supabase giả qua `vi.doMock`; mỗi test nạp lại module (cờ "chưa
 * có hàm" là biến của module).
 */

type RpcResult = { data: unknown; error: unknown; status?: number };

interface Setup {
  configured?: boolean;
  stored?: boolean;
  session?: unknown;
  answer?: (name: string) => RpcResult;
}

async function load({
  configured = true,
  stored = true,
  session = { user: { id: "user-a" } },
  answer = () => ({ data: null, error: null, status: 204 }),
}: Setup = {}) {
  vi.resetModules();
  const rpc = vi.fn(async (name: string, _args?: Record<string, unknown>) => answer(name));
  const client = { rpc, auth: { getSession: async () => ({ data: { session } }) } };
  const loadSupabase = vi.fn(async () => (configured ? client : null));
  vi.doMock("@/lib/supabase", () => ({
    SUPABASE_CONFIGURED: configured,
    hasStoredSession: () => stored,
    loadSupabase,
  }));
  const api = await import("./stats-api");
  return { api, rpc, loadSupabase };
}

describe("stats-api (RPC arcade_*, CR-029)", { timeout: 30_000 }, () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.doUnmock("@/lib/supabase");
    vi.restoreAllMocks();
  });

  it("recordArcadePlay gọi arcade_record_play với p_game_id", async () => {
    const { api, rpc } = await load();
    await expect(api.recordArcadePlay("chalk-detective")).resolves.toEqual({
      ok: true,
      data: null,
    });
    expect(rpc).toHaveBeenCalledWith("arcade_record_play", { p_game_id: "chalk-detective" });
  });

  it("recordArcadeSolve gửi thời gian đã làm tròn", async () => {
    const { api, rpc } = await load();
    await expect(api.recordArcadeSolve("chalk-detective", "case-03", 61_234.6)).resolves.toEqual({
      ok: true,
      data: null,
    });
    expect(rpc).toHaveBeenCalledWith("arcade_record_solve", {
      p_game_id: "chalk-detective",
      p_level_id: "case-03",
      p_time_ms: 61_235,
    });
  });

  it("recordArcadeSolve: id sai dạng / thời gian ngoài 1 s…24 h → error, không gọi mạng", async () => {
    const { api, rpc, loadSupabase } = await load();
    const bad: [string, string, number][] = [
      ["chalk-detective", "case-01", 999],
      ["chalk-detective", "case-01", 86_400_001],
      ["chalk-detective", "case-01", Number.NaN],
      ["chalk-detective", "Case 01", 5_000],
      ["Chalk", "case-01", 5_000],
    ];
    for (const [game, level, ms] of bad) {
      await expect(api.recordArcadeSolve(game, level, ms)).resolves.toEqual({
        ok: false,
        reason: "error",
      });
    }
    await expect(api.recordArcadePlay("")).resolves.toEqual({ ok: false, reason: "error" });
    await expect(api.fetchArcadeMyStats("x y")).resolves.toEqual({ ok: false, reason: "error" });
    expect(rpc).not.toHaveBeenCalled();
    expect(loadSupabase).not.toHaveBeenCalled();
  });

  it("fetchArcadeMyStats đọc JSON qua parseMyStats", async () => {
    const { api, rpc } = await load({
      answer: () => ({
        data: {
          firstPlayedAt: "2026-12-01T00:00:00+00:00",
          lastPlayedAt: "2026-12-03T00:00:00+00:00",
          plays: 4,
          solves: 2,
          coopSolves: 1,
          totalPlayMs: 150_000,
          levels: { "case-01": { bestTimeMs: 60_000, solves: 2, coopSolves: 1 }, "BAD ID": {} },
        },
        error: null,
      }),
    });
    await expect(api.fetchArcadeMyStats("chalk-detective")).resolves.toEqual({
      ok: true,
      data: {
        firstPlayedAt: "2026-12-01T00:00:00+00:00",
        lastPlayedAt: "2026-12-03T00:00:00+00:00",
        plays: 4,
        solves: 2,
        coopSolves: 1,
        totalPlayMs: 150_000,
        levels: { "case-01": { bestTimeMs: 60_000, solves: 2, coopSolves: 1 } },
      },
    });
    expect(rpc).toHaveBeenCalledWith("arcade_my_stats", { p_game_id: "chalk-detective" });
  });

  it("chưa cấu hình → not-configured; chưa có phiên → no-session, không tải supabase-js", async () => {
    const off = await load({ configured: false });
    await expect(off.api.fetchArcadeMyStats("chalk-detective")).resolves.toEqual({
      ok: false,
      reason: "not-configured",
    });
    expect(off.loadSupabase).not.toHaveBeenCalled();

    const guest = await load({ stored: false });
    await expect(guest.api.recordArcadePlay("chalk-detective")).resolves.toEqual({
      ok: false,
      reason: "no-session",
    });
    expect(guest.loadSupabase).not.toHaveBeenCalled();

    // Phiên trên máy đã bị đăng xuất ở tab khác.
    const gone = await load({ session: null });
    await expect(gone.api.recordArcadePlay("chalk-detective")).resolves.toEqual({
      ok: false,
      reason: "no-session",
    });
    expect(gone.rpc).not.toHaveBeenCalled();
  });

  it("DB chưa có hàm (PGRST202) → error, sau đó thôi gọi tới khi reset", async () => {
    const { api, rpc } = await load({
      answer: () => ({ data: null, error: { code: "PGRST202", message: "missing" }, status: 404 }),
    });
    await expect(api.fetchArcadeMyStats("chalk-detective")).resolves.toEqual({
      ok: false,
      reason: "error",
    });
    await expect(api.recordArcadePlay("chalk-detective")).resolves.toEqual({
      ok: false,
      reason: "error",
    });
    expect(rpc).toHaveBeenCalledTimes(1);
    api.resetArcadeStatsAvailability();
    await api.recordArcadePlay("chalk-detective");
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it("lỗi khác (vd. 'limit', mạng) → error nhưng vẫn gọi lại lần sau", async () => {
    let n = 0;
    const { api, rpc } = await load({
      answer: () => {
        n++;
        if (n === 1) return { data: null, error: { code: "P0001", message: "limit" }, status: 400 };
        throw new Error("mạng hỏng");
      },
    });
    await expect(api.recordArcadePlay("chalk-detective")).resolves.toEqual({
      ok: false,
      reason: "error",
    });
    await expect(api.fetchArcadeMyStats("chalk-detective")).resolves.toEqual({
      ok: false,
      reason: "error",
    });
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it("dữ liệu lạ của arcade_my_stats → thống kê rỗng, không ném", async () => {
    const { api } = await load({ answer: () => ({ data: "hỏng", error: null }) });
    await expect(api.fetchArcadeMyStats("chalk-detective")).resolves.toEqual({
      ok: true,
      data: emptyMyStats(),
    });
  });

  it("tham số gửi khớp chữ ký hàm trong migration", async () => {
    const sql = readFileSync(
      new URL(
        "../../../../../supabase/migrations/20261203000000_arcade_stats.sql",
        import.meta.url,
      ),
      "utf8",
    );
    const names = (fn: string) => {
      const m = new RegExp(`create or replace function public\\.${fn}\\(([^)]*)\\)`).exec(sql);
      return (m?.[1] ?? "")
        .split(",")
        .map((p) => p.trim().split(/\s+/)[0])
        .filter(Boolean);
    };
    const { api, rpc } = await load();
    await api.recordArcadePlay("chalk-detective");
    await api.recordArcadeSolve("chalk-detective", "case-01", 5_000);
    await api.fetchArcadeMyStats("chalk-detective");
    for (const [name, args] of rpc.mock.calls) {
      expect(Object.keys(args ?? {}), name).toEqual(names(name));
    }
    expect(rpc).toHaveBeenCalledTimes(3);
  });
});
