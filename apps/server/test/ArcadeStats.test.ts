import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import {
  type ArcadeResultRecord,
  MemoryResultStore,
  NoopResultStore,
  type ResultStore,
} from "../src/store/ResultStore";
import {
  ARCADE_ID_PATTERN,
  ARCADE_MAX_TIME_MS,
  ARCADE_MIN_TIME_MS,
  arcadeSolveParams,
  SupabaseResultStore,
} from "../src/store/SupabaseResultStore";

/**
 * Thống kê Arcade phía server (CR-029, ADR 0020 mục 3): `recordArcadeResult` của 3 bản store, và
 * đối chiếu tham số / quyền gọi với migration `20261203000000_arcade_stats.sql` (repo chưa có
 * Postgres để chạy thử migration, nên kiểm hợp đồng bằng cách đọc file SQL).
 */

const MIGRATION = new URL(
  "../../../supabase/migrations/20261203000000_arcade_stats.sql",
  import.meta.url,
);

const USER = "6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e0f";
const ENTRY: ArcadeResultRecord = {
  userId: USER,
  gameId: "chalk-detective",
  levelId: "case-07",
  timeMs: 95_432.4,
  coop: true,
};

describe("arcadeSolveParams (luật của DB)", () => {
  it("đổi sang tham số RPC, làm tròn thời gian về ms nguyên", () => {
    expect(arcadeSolveParams(ENTRY)).toEqual({
      p_user_id: USER,
      p_game_id: "chalk-detective",
      p_level_id: "case-07",
      p_time_ms: 95_432,
      p_coop: true,
    });
    expect(arcadeSolveParams({ ...ENTRY, coop: false })?.p_coop).toBe(false);
  });

  it("biên thời gian: 1 s và 24 h được, ngoài đó bỏ", () => {
    expect(arcadeSolveParams({ ...ENTRY, timeMs: ARCADE_MIN_TIME_MS })?.p_time_ms).toBe(1_000);
    expect(arcadeSolveParams({ ...ENTRY, timeMs: 999.5 })?.p_time_ms).toBe(1_000);
    expect(arcadeSolveParams({ ...ENTRY, timeMs: ARCADE_MAX_TIME_MS })?.p_time_ms).toBe(86_400_000);
    for (const timeMs of [0, 999, 999.4, 86_400_001, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(arcadeSolveParams({ ...ENTRY, timeMs }), String(timeMs)).toBeNull();
    }
  });

  it("id sai dạng hoặc thiếu người → bỏ", () => {
    for (const bad of ["", "Case-01", "case 01", "case_01", "a".repeat(41), "vụ-1"]) {
      expect(arcadeSolveParams({ ...ENTRY, levelId: bad }), bad).toBeNull();
      expect(arcadeSolveParams({ ...ENTRY, gameId: bad }), bad).toBeNull();
    }
    expect(arcadeSolveParams({ ...ENTRY, levelId: "a".repeat(40) })).not.toBeNull();
    expect(arcadeSolveParams({ ...ENTRY, userId: "" })).toBeNull();
  });
});

describe("recordArcadeResult — bản rỗng và bản trong RAM", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("NoopResultStore: không làm gì, không ném", async () => {
    const store: ResultStore = new NoopResultStore();
    await expect(store.recordArcadeResult(ENTRY)).resolves.toBeUndefined();
  });

  it("MemoryResultStore: ghi nguyên văn từng lần gọi (không kiểm luật DB)", async () => {
    const store = new MemoryResultStore();
    await store.recordArcadeResult(ENTRY);
    await store.recordArcadeResult({ ...ENTRY, levelId: "case-01", timeMs: 10, coop: false });
    expect(store.arcadeCalls).toBe(2);
    expect(store.arcadeResults).toEqual([
      ENTRY,
      { ...ENTRY, levelId: "case-01", timeMs: 10, coop: false },
    ]);
    // Bản sao: sửa object đã truyền không đổi bản ghi.
    expect(store.arcadeResults[0]).not.toBe(ENTRY);
  });

  it("MemoryResultStore failArcade: đếm lần gọi, không ghi, chỉ log, không ném", async () => {
    const store = new MemoryResultStore();
    store.failArcade = true;
    await expect(store.recordArcadeResult(ENTRY)).resolves.toBeUndefined();
    expect(store.arcadeCalls).toBe(1);
    expect(store.arcadeResults).toEqual([]);
    expect(console.warn).toHaveBeenCalled();
  });
});

describe("SupabaseResultStore.recordArcadeResult (fetch giả)", () => {
  const BASE = "https://brain-rizz-test.supabase.co";
  let fetchSpy: MockInstance<typeof fetch>;
  let warn: MockInstance<typeof console.warn>;

  /** Các lần gọi RPC (bỏ qua mọi request khác của supabase-js nếu có). */
  function rpcCalls() {
    return fetchSpy.mock.calls
      .map(([input, init]) => ({
        url: input instanceof Request ? input.url : String(input),
        init,
      }))
      .filter((c) => c.url.includes("/rest/v1/rpc/"));
  }

  beforeEach(() => {
    fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => new Response(null, { status: 204 }));
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("gọi RPC arcade_record_solve_server bằng khoá secret với đúng tham số", async () => {
    const store = new SupabaseResultStore(BASE, "sb_secret_test");
    await expect(store.recordArcadeResult(ENTRY)).resolves.toBeUndefined();

    const calls = rpcCalls();
    expect(calls).toHaveLength(1);
    const [call] = calls;
    expect(call?.url).toBe(`${BASE}/rest/v1/rpc/arcade_record_solve_server`);
    expect(call?.init?.method).toBe("POST");
    expect(JSON.parse(String(call?.init?.body))).toEqual({
      p_user_id: USER,
      p_game_id: "chalk-detective",
      p_level_id: "case-07",
      p_time_ms: 95_432,
      p_coop: true,
    });
    expect(new Headers(call?.init?.headers).get("apikey")).toBe("sb_secret_test");
    expect(warn).not.toHaveBeenCalled();
  });

  it("DB báo lỗi (vd. chưa chạy migration) → chỉ log, không ném", async () => {
    fetchSpy.mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            code: "PGRST202",
            message: "Could not find the function public.arcade_record_solve_server",
            details: null,
            hint: null,
          }),
          { status: 404, headers: { "content-type": "application/json" } },
        ),
    );
    const store = new SupabaseResultStore(BASE, "sb_secret_test");
    await expect(store.recordArcadeResult(ENTRY)).resolves.toBeUndefined();
    expect(rpcCalls()).toHaveLength(1);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[1])).toContain("arcade_record_solve_server");
  });

  it("mạng lỗi → chỉ log, không ném", async () => {
    fetchSpy.mockImplementation(async () => {
      throw new TypeError("fetch failed");
    });
    const store = new SupabaseResultStore(BASE, "sb_secret_test");
    await expect(store.recordArcadeResult(ENTRY)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });

  it("kết quả DB sẽ từ chối → không gọi mạng, chỉ log", async () => {
    const store = new SupabaseResultStore(BASE, "sb_secret_test");
    await store.recordArcadeResult({ ...ENTRY, timeMs: 400 });
    await store.recordArcadeResult({ ...ENTRY, levelId: "Vụ 1" });
    expect(rpcCalls()).toHaveLength(0);
    expect(warn).toHaveBeenCalledTimes(2);
  });
});

// =====================================================================================
// Đối chiếu với file migration
// =====================================================================================

/** Bỏ comment dòng, gộp khoảng trắng, tách theo `;` ngoài thân hàm `$$ … $$`. */
function statements(sql: string): string[] {
  const noComments = sql.replace(/--[^\n]*/g, "");
  const out: string[] = [];
  let current = "";
  let inBody = false;
  for (let i = 0; i < noComments.length; i++) {
    if (noComments.startsWith("$$", i)) {
      inBody = !inBody;
      current += "$$";
      i++;
      continue;
    }
    const ch = noComments[i] as string;
    if (ch === ";" && !inBody) {
      out.push(current.replace(/\s+/g, " ").trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim() !== "") out.push(current.replace(/\s+/g, " ").trim());
  return out.filter((s) => s !== "");
}

/** Tên tham số theo thứ tự trong `create or replace function public.<name>(…)`. */
function paramNames(fn: string): string[] {
  const match = new RegExp(`create or replace function public\\.${fn}\\(([^)]*)\\)`).exec(sql);
  if (!match) throw new Error(`Không thấy hàm ${fn}`);
  return (match[1] as string)
    .split(",")
    .map((p) => p.trim().split(/\s+/)[0] as string)
    .filter((p) => p !== "");
}

/** Vai trò được grant / bị revoke EXECUTE của một hàm (theo chữ ký đầy đủ). */
function executeRoles(kind: "grant" | "revoke", signature: string): string[] {
  const prefix = `${kind} execute on function public.${signature} ${kind === "grant" ? "to" : "from"} `;
  return stmts
    .filter((s) => s.startsWith(prefix))
    .flatMap((s) => s.slice(prefix.length).split(","))
    .map((r) => r.trim())
    .sort();
}

const sql = readFileSync(MIGRATION, "utf8");
const stmts = statements(sql);
const functions = stmts.filter((s) => s.startsWith("create or replace function "));

describe("migration 20261203000000_arcade_stats.sql (hợp đồng ADR 0020 mục 3)", () => {
  it("tham số arcade_record_solve_server khớp thứ store gửi; chỉ p_coop có mặc định", () => {
    const sent = arcadeSolveParams(ENTRY);
    expect(paramNames("arcade_record_solve_server")).toEqual(Object.keys(sent ?? {}));
    // Gọi đúng 4 tham số như ADR (không có p_coop) vẫn chạy: p_coop mặc định true.
    expect(sql).toMatch(/p_coop boolean default true\s*\)\s*returns void/);
  });

  it("đủ 3 RPC client + 1 RPC server đúng tên và chữ ký", () => {
    expect(paramNames("arcade_record_play")).toEqual(["p_game_id"]);
    expect(paramNames("arcade_record_solve")).toEqual(["p_game_id", "p_level_id", "p_time_ms"]);
    expect(paramNames("arcade_my_stats")).toEqual(["p_game_id"]);
    expect(sql).toMatch(/function public\.arcade_my_stats\(p_game_id text\)\s*returns jsonb/);
  });

  it("RPC server chỉ service_role gọi được; RPC client chỉ authenticated; hàm nội bộ không ai", () => {
    const server = "arcade_record_solve_server(uuid, text, text, int, boolean)";
    expect(executeRoles("grant", server)).toEqual(["service_role"]);
    expect(executeRoles("revoke", server)).toEqual(["anon", "authenticated", "public"]);

    for (const fn of [
      "arcade_record_play(text)",
      "arcade_record_solve(text, text, int)",
      "arcade_my_stats(text)",
    ]) {
      expect(executeRoles("grant", fn), fn).toEqual(["authenticated"]);
      expect(executeRoles("revoke", fn), fn).toEqual(["anon", "public"]);
    }

    for (const fn of [
      "arcade_lock_user_game(uuid, text)",
      "arcade_apply_solve(uuid, text, text, int, boolean)",
    ]) {
      expect(executeRoles("grant", fn), fn).toEqual([]);
      expect(executeRoles("revoke", fn), fn).toEqual(["anon", "authenticated", "public"]);
    }
    // Không sót hàm nào chưa revoke.
    expect(functions).toHaveLength(6);
  });

  it("mọi hàm đặt search_path rỗng; RPC công khai là security definer theo auth.uid()", () => {
    for (const fn of functions) {
      expect(fn, fn.slice(0, 80)).toContain("set search_path = ''");
    }
    for (const name of ["arcade_record_play", "arcade_record_solve", "arcade_my_stats"]) {
      const fn = functions.find((f) => f.startsWith(`create or replace function public.${name}(`));
      expect(fn, name).toContain("security definer");
      expect(fn, name).toContain("v_uid uuid := auth.uid()");
      expect(fn, name).toContain("errcode = '28000'");
    }
  });

  it("2 bảng bật RLS, không policy, revoke all khỏi anon/authenticated, cascade theo auth.users", () => {
    for (const table of ["arcade_stats", "arcade_level_results"]) {
      expect(stmts).toContain(`alter table public.${table} enable row level security`);
      expect(stmts).toContain(`revoke all on table public.${table} from anon, authenticated`);
      const create = stmts.find((s) => s.startsWith(`create table public.${table} (`));
      expect(create, table).toContain(
        "user_id uuid not null references auth.users (id) on delete cascade",
      );
    }
    expect(sql).not.toMatch(/create policy/i);
  });

  it("dạng id và biên thời gian trong SQL khớp hằng số của server", () => {
    const patterns = [...sql.matchAll(/!?~ '([^']*)'/g)].map((m) => m[1]);
    expect(patterns.length).toBeGreaterThanOrEqual(6);
    for (const p of patterns) expect(p).toBe(ARCADE_ID_PATTERN.source);

    const bounds = [...sql.matchAll(/between (\d+) and (\d+)/g)].map((m) => [
      Number(m[1]),
      Number(m[2]),
    ]);
    expect(bounds.length).toBeGreaterThanOrEqual(2);
    for (const b of bounds) expect(b).toEqual([ARCADE_MIN_TIME_MS, ARCADE_MAX_TIME_MS]);
  });

  it("arcade_my_stats trả đúng các khoá camelCase của ADR", () => {
    const fn = functions.find((f) =>
      f.startsWith("create or replace function public.arcade_my_stats("),
    );
    for (const key of [
      "firstPlayedAt",
      "lastPlayedAt",
      "plays",
      "solves",
      "coopSolves",
      "totalPlayMs",
      "levels",
      "bestTimeMs",
    ]) {
      expect(fn, key).toContain(`'${key}'`);
    }
  });
});
