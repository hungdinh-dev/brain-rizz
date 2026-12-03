import {
  type AnyCoopGameModule,
  ARCADE_JOIN_ERRORS,
  ARCADE_RECONNECT_WINDOW_S,
  ArcadeActionSchema,
  ArcadeClientMessage,
  ArcadeCreateOptionsSchema,
  type ArcadeCursorHidePayload,
  ArcadeCursorHideSchema,
  type ArcadeCursorPayload,
  ArcadeCursorSchema,
  type ArcadeErrorCode,
  type ArcadeErrorPayload,
  type ArcadeEventPayload,
  ArcadeJoinOptionsSchema,
  type ArcadePhase,
  ArcadePingSchema,
  type ArcadePongPayload,
  ArcadeServerMessage,
  ArcadeStartSchema,
  type CoopApply,
  type CoopResult,
  getCoopGame,
} from "@brain-rizz/arcade";
import { generateRoomCode } from "@brain-rizz/shared";
import { type Client, matchMaker, Room } from "colyseus";
import { getResultStore } from "../store/ResultStore";
import { CursorLimiter } from "./CursorLimiter";
import { needsOwnership, ownsRequested, type RequestedLoadout, resolveLoadout } from "./loadout";
import { ArcadePlayer, ArcadeState } from "./schema/ArcadeState";

/**
 * Phòng chơi chung khu Arcade (ADR 0020, CR-029) — một loại phòng cho MỌI game Arcade co-op.
 *
 * Phòng chạy mô-đun game thuần đăng ký trong `@brain-rizz/arcade` (`COOP_GAMES`) làm trọng tài:
 * mỗi tin `action` qua zod của giao thức → `actionSchema` của mô-đun → `apply` với giờ server →
 * `snapshot` (JSON state của mô-đun) + `version` trong state đồng bộ. Lỗi chỉ gửi cho người gửi.
 *
 * Pha: lobby (chưa mở ván) → playing → done (phá xong lần đầu: ghi thống kê cho người có tài
 * khoản) → playing (chủ phòng `start` ván mới, ở bất kỳ pha nào). Vào phòng được ở mọi pha.
 *
 * Con trỏ trực tiếp: tin tạm, KHÔNG vào state. Server kiểm zod, giới hạn `CURSOR_MAX_PER_SECOND`
 * tin/giây/người (dư thì bỏ, không báo lỗi), chuyển cho mọi người trừ người gửi kèm `id`. Rớt mạng
 * hoặc rời phòng → `cursor-hide`.
 *
 * Vào bằng mã 4 ký tự như phòng party (`generateRoomCode`, phòng riêng). Rời phòng: client gửi
 * LEAVE_ROOM của Colyseus rồi tự đóng (`closeRoom` của web) — không dựa vào khung đóng (ADR 0018).
 * Phòng không bao giờ tự đóng kết nối của ai; trống thì Colyseus tự huỷ.
 *
 * Token phiên Supabase chỉ dùng để biết `userId` (không vào state), như PartyRoom; nhân vật thú khoá
 * chỉ dùng được khi đã mở (`resolveLoadout`), chưa thì `khoi`.
 */
/** Tối đa tin `start` + `action` mỗi người trong 1 giây (dư thì bỏ). */
export const ARCADE_ACTION_MAX_PER_SECOND = 10;

export class ArcadeRoom extends Room<{ state: ArcadeState }> {
  override state = new ArcadeState();

  /** Mô-đun của game phòng này (đặt trong `onCreate`). */
  private module!: AnyCoopGameModule;
  /** State của mô-đun cho ván hiện tại (bản gốc; `snapshot` là bản JSON). `null` khi chưa mở ván. */
  private game: unknown = null;
  private store = getResultStore();
  /** sessionId → user_id đã xác thực (`null` nếu token sai). Không đồng bộ xuống client. */
  private userIds = new Map<string, Promise<string | null>>();
  private cursors = new CursorLimiter();
  /**
   * Giới hạn `start` + `action` mỗi người (QA CR-029): người chơi thật bấm/kéo không quá vài lần mỗi
   * giây; spam (vd đặt quân rồi xoá hết liên tục) bị bỏ lặng lẽ để không phát toast/âm thanh dồn dập
   * cho cả phòng và không đốt CPU server Free. Cùng kiểu cửa sổ trượt với con trỏ.
   */
  private actions = new CursorLimiter(ARCADE_ACTION_MAX_PER_SECOND);

  override messages = {
    [ArcadeClientMessage.Start]: (client: Client, raw: unknown) => {
      if (!this.actions.consume(client.sessionId, Date.now())) return;
      const msg = ArcadeStartSchema.safeParse(raw);
      if (!msg.success) return this.fail(client, "start", "invalid");
      if (client.sessionId !== this.state.hostId) return this.fail(client, "start", "not-host");
      const params = this.module.paramsSchema.safeParse(msg.data.params);
      if (!params.success) return this.fail(client, "start", "invalid");
      if (this.connectedCount() < this.module.minPlayers) {
        return this.fail(client, "start", "too-few-players");
      }
      this.startGame(params.data, client.sessionId);
    },

    [ArcadeClientMessage.Action]: (client: Client, raw: unknown) => {
      if (!this.actions.consume(client.sessionId, Date.now())) return;
      const msg = ArcadeActionSchema.safeParse(raw);
      if (!msg.success) return this.fail(client, "action", "invalid");
      if (this.state.phase !== ("playing" satisfies ArcadePhase)) {
        return this.fail(client, "action", "bad-phase");
      }
      const player = this.state.players.get(client.sessionId);
      if (!player) return;
      const action = this.module.actionSchema.safeParse(msg.data.action);
      if (!action.success) return this.fail(client, "action", "invalid");
      let res: CoopApply<unknown>;
      try {
        res = this.module.apply(
          this.game,
          action.data,
          { id: client.sessionId, index: player.color },
          { now: Date.now() },
        );
      } catch (err) {
        console.error(`[ArcadeRoom ${this.roomId}] Mô-đun ${this.module.id} lỗi:`, err);
        return this.fail(client, "action", "rejected", "internal");
      }
      if (!res.ok) return this.fail(client, "action", "rejected", res.error);
      // Mô-đun trả đúng object cũ = không đổi gì: không tăng version, không gửi bản vá.
      if (res.state !== this.game) {
        this.game = res.state;
        this.writeSnapshot();
      }
      if (res.event) this.broadcastEvent(res.event);
      this.checkDone();
    },

    [ArcadeClientMessage.Cursor]: (client: Client, raw: unknown) => {
      if (!this.allowCursor(client)) return;
      const msg = ArcadeCursorSchema.safeParse(raw);
      if (!msg.success) return;
      const payload: ArcadeCursorPayload = { id: client.sessionId, ...msg.data };
      this.broadcast(ArcadeServerMessage.Cursor, payload, { except: client });
    },

    [ArcadeClientMessage.CursorHide]: (client: Client, raw: unknown) => {
      if (!this.allowCursor(client)) return;
      if (!ArcadeCursorHideSchema.safeParse(raw).success) return;
      this.hideCursor(client);
    },

    // Đo lệch giờ (đồng hồ chơi chung tính từ giờ server mở ván). Chung giới hạn với con trỏ.
    [ArcadeClientMessage.Ping]: (client: Client, raw: unknown) => {
      if (!this.allowCursor(client)) return;
      const msg = ArcadePingSchema.safeParse(raw);
      if (!msg.success) return;
      const pong: ArcadePongPayload = { clientTime: msg.data.clientTime, serverTime: Date.now() };
      client.send(ArcadeServerMessage.Pong, pong);
    },
  };

  // ---------------------------------------------------------------- lifecycle

  override async onCreate(options: unknown) {
    const opts = ArcadeCreateOptionsSchema.safeParse(options ?? {});
    const module = opts.success ? getCoopGame(opts.data.gameId) : undefined;
    if (!opts.success || !module) throw new Error(ARCADE_JOIN_ERRORS.unknownGame);
    this.module = module;
    this.maxClients = module.maxPlayers;
    this.state.gameId = module.id;
    // Tạo kèm tham số (vd. đang mở vụ 5 thì bấm "Chơi cùng bạn"): mở ván ngay nếu chơi được từ 1 người.
    if (opts.data.params !== undefined) {
      const params = module.paramsSchema.safeParse(opts.data.params);
      if (!params.success) throw new Error(ARCADE_JOIN_ERRORS.invalidParams);
      if (module.minPlayers <= 1) this.startGame(params.data, null);
    }
    this.roomId = await this.uniqueRoomCode();
    // Phòng riêng: chỉ vào được bằng mã, không bị ghép ngẫu nhiên.
    await this.setPrivate(true);
  }

  override onJoin(client: Client, options: unknown) {
    const opts = ArcadeJoinOptionsSchema.parse(options ?? {});
    if (opts.gameId !== this.state.gameId) throw new Error(ARCADE_JOIN_ERRORS.wrongGame);
    const requested: RequestedLoadout = { avatar: opts.character, accessories: [] };
    const player = new ArcadePlayer();
    player.name = opts.name;
    player.color = this.freeColor();
    // Bản an toàn ngay (thú khoá → khoi); có token hợp lệ thì nạp quyền chạy nền rồi áp lại.
    player.character = resolveLoadout(requested, null).avatar;
    this.state.players.set(client.sessionId, player);
    if (!this.state.hostId) this.state.hostId = client.sessionId;
    this.authenticate(client.sessionId, opts.accessToken, requested);
  }

  override async onDrop(client: Client) {
    const p = this.state.players.get(client.sessionId);
    if (p) p.connected = false;
    this.hideCursor(client);
    // Giữ chỗ (và quyền chủ phòng) để người chơi điện thoại chuyển app / mất sóng quay lại được.
    await this.allowReconnection(client, ARCADE_RECONNECT_WINDOW_S);
  }

  override onReconnect(client: Client) {
    const p = this.state.players.get(client.sessionId);
    if (p) p.connected = true;
  }

  override onLeave(client: Client) {
    const id = client.sessionId;
    this.state.players.delete(id);
    this.userIds.delete(id);
    this.cursors.forget(id);
    this.actions.forget(id);
    this.hideCursor(client);
    if (this.state.hostId === id) this.state.hostId = this.nextHost();
  }

  // ---------------------------------------------------------------- ván chơi

  /** Mở ván mới (`actor` = chủ phòng gửi `start`, `null` khi mở ngay lúc tạo phòng). */
  private startGame(params: unknown, actor: string | null) {
    this.game = this.module.create(params, { now: Date.now() });
    this.state.phase = "playing" satisfies ArcadePhase;
    this.writeSnapshot();
    if (actor) this.broadcastEvent({ kind: "start", actor });
    this.checkDone();
  }

  private writeSnapshot() {
    this.state.snapshot = JSON.stringify(this.game);
    this.state.version += 1;
  }

  /** Ván vừa xong lần đầu → `done` + ghi thống kê. Ván mới (`start`) lại bắt đầu từ `playing`. */
  private checkDone() {
    if (this.state.phase !== ("playing" satisfies ArcadePhase) || this.game === null) return;
    const result = this.module.result(this.game);
    if (!result) return;
    this.state.phase = "done" satisfies ArcadePhase;
    this.recordResult(result).catch((err: unknown) => {
      console.error(`[ArcadeRoom ${this.roomId}] Không ghi được thống kê:`, err);
    });
  }

  /**
   * Ghi thống kê cho mọi người đang trong phòng lúc phá xong (kể cả đang giữ chỗ) có tài khoản; một
   * tài khoản mở hai thẻ chỉ ghi một lần. Chờ các lượt xác thực đang chạy. Lỗi một người không chặn
   * người khác. `coop` (cộng `coop_solves`) chỉ khi phòng có từ 2 ghế — mở phòng rồi phá một mình
   * vẫn tính lần phá, không tính chơi chung.
   */
  private async recordResult(result: CoopResult) {
    const gameId = this.state.gameId;
    const coop = this.state.players.size >= 2;
    const lookups = [...this.state.players.keys()].map(
      (id) => this.userIds.get(id) ?? Promise.resolve(null),
    );
    const userIds = new Set((await Promise.all(lookups)).filter((u): u is string => !!u));
    await Promise.all(
      [...userIds].map(async (userId) => {
        try {
          await this.store.recordArcadeResult({
            userId,
            gameId,
            levelId: result.levelId,
            timeMs: result.timeMs,
            coop,
          });
        } catch (err) {
          console.warn(`[ArcadeRoom ${this.roomId}] Không ghi được thống kê một người:`, err);
        }
      }),
    );
  }

  // ---------------------------------------------------------------- tài khoản

  /**
   * Xác thực token chạy nền (không chặn vào phòng), như PartyRoom. Xin thú khoá → nạp quyền một
   * lần rồi áp lại nếu người đó còn trong phòng.
   */
  private authenticate(id: string, token: string | undefined, requested: RequestedLoadout) {
    if (!this.store.enabled || !token) return;
    const task = this.store.verifyToken(token).catch(() => null);
    this.userIds.set(id, task);
    if (!needsOwnership(requested)) return;
    void task.then(async (userId) => {
      if (!userId) return;
      const owned = await this.store
        .loadCosmetics(userId, { isEnough: (o) => ownsRequested(requested, o) })
        .catch(() => null);
      const p = this.state.players.get(id);
      if (p && owned && this.userIds.get(id) === task) {
        p.character = resolveLoadout(requested, owned).avatar;
      }
    });
  }

  // ---------------------------------------------------------------- helpers

  /** Con trỏ chỉ từ người đang trong phòng, trong giới hạn tần suất. */
  private allowCursor(client: Client) {
    return (
      this.state.players.has(client.sessionId) && this.cursors.consume(client.sessionId, Date.now())
    );
  }

  private hideCursor(client: Client) {
    const payload: ArcadeCursorHidePayload = { id: client.sessionId };
    this.broadcast(ArcadeServerMessage.CursorHide, payload, { except: client });
  }

  private broadcastEvent(event: ArcadeEventPayload) {
    this.broadcast(ArcadeServerMessage.Event, event);
  }

  private fail(
    client: Client,
    source: ArcadeErrorPayload["source"],
    code: ArcadeErrorCode,
    reason?: string,
  ) {
    const payload: ArcadeErrorPayload =
      reason === undefined ? { code, source } : { code, source, reason };
    client.send(ArcadeServerMessage.Error, payload);
  }

  private connectedCount() {
    let n = 0;
    for (const p of this.state.players.values()) if (p.connected) n++;
    return n;
  }

  /** Ghế/màu nhỏ nhất chưa ai dùng. */
  private freeColor() {
    const used = new Set([...this.state.players.values()].map((p) => p.color));
    let color = 0;
    while (used.has(color)) color++;
    return color;
  }

  /** Chủ phòng mới: người vào sớm nhất đang kết nối, không có thì người vào sớm nhất (đang giữ chỗ). */
  private nextHost(): string {
    let fallback = "";
    for (const [id, p] of this.state.players.entries()) {
      if (p.connected) return id;
      fallback ||= id;
    }
    return fallback;
  }

  private async uniqueRoomCode(): Promise<string> {
    for (let attempt = 0; attempt < 20; attempt++) {
      const code = generateRoomCode();
      const existing = await matchMaker.query({ roomId: code });
      if (existing.length === 0) return code;
    }
    throw new Error("Không tạo được mã phòng, hãy thử lại.");
  }
}
