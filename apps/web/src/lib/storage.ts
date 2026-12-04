/**
 * localStorage / sessionStorage an toàn: chế độ riêng tư hoặc bị chặn cookie thì đọc ra null,
 * ghi thì bỏ qua — không làm vỡ app.
 */
function safe(getStorage: () => Storage) {
  return {
    get(key: string): string | null {
      try {
        return getStorage().getItem(key);
      } catch {
        return null;
      }
    },
    set(key: string, value: string) {
      try {
        getStorage().setItem(key, value);
      } catch {
        /* bỏ qua */
      }
    },
    remove(key: string) {
      try {
        getStorage().removeItem(key);
      } catch {
        /* bỏ qua */
      }
    },
  };
}

export const safeLocal = safe(() => localStorage);
export const safeSession = safe(() => sessionStorage);

/** Khoá lưu trữ dùng trong app — gom một chỗ để không trùng tên. */
export const STORAGE_KEYS = {
  profile: "brain-rizz:profile",
  reconnect: "brain-rizz:reconnect",
  theme: "brain-rizz:theme",
  language: "brain-rizz:lang",
  /** Nhạc nền: bật/tắt, âm lượng, bài đang nghe (JSON). */
  music: "brain-rizz:music",
  /** Âm thanh hiệu ứng khi bấm nút: "on" | "off". */
  sfx: "brain-rizz:sfx",
  /** Hiệu ứng chuyển động: "system" | "on" (CR-010). */
  motion: "brain-rizz:motion",
  /** Kỷ lục luyện tập trên máy + độ khó lần trước của từng game (JSON, UC-13). */
  practice: "brain-rizz:practice",
  /** Game yêu thích ở Luyện tập (CR-020): `{ ids, synced }` (JSON), đồng bộ với tài khoản khi có phiên. */
  favorites: "brain-rizz:favorites",
  /** Chat trong phòng (CR-011): người bị tắt tiếng theo mã phòng (JSON, chỉ trên máy này). */
  chatMute: "brain-rizz:chat-mute",
  /** Cột chat máy tính đang thu gọn: "1" | không có. */
  chatCollapsed: "brain-rizz:chat-collapsed",
  /** Phiên Supabase (supabase-js tự đọc/ghi; app chỉ xem có hay không để khỏi tải thư viện sớm). */
  auth: "brain-rizz:auth",
  /** sessionStorage: đang đi đăng nhập Google, quay về thì mở lại màn Tài khoản / trang quản trị. */
  oauthReturn: "brain-rizz:oauth-return",
  /** sessionStorage: luồng Google đang đi ("link" | "signin") để ghi đúng sự kiện đăng nhập (CR-019). */
  oauthFlow: "brain-rizz:oauth-flow",
  /** Mục trang quản trị đang mở lần trước (CR-019, chỉ trên máy này). */
  adminSection: "brain-rizz:admin-section",
  /**
   * Bạn đồng hành đã thấy mở khoá trên máy này (CR-024, JSON mảng id thú): thú mới mở mà chưa có ở
   * đây thì hiện hộp chúc mừng. Chưa có khoá = lần đầu (ghi lại, không chúc mừng thú mở sẵn).
   */
  petsSeen: "brain-rizz:pets-seen",
  /** Arcade · Phá Án (chalk-detective) (CR-028, JSON): vụ đã phá + thời gian tốt nhất, ván đang chơi dở. */
  arcadeChalkDetective: "brain-rizz:arcade:chalk-detective",
  /**
   * sessionStorage: phòng chơi chung Arcade đang ở (CR-029, JSON `{ code, token }`): tải lại trang
   * thì nối lại đúng ghế cũ (token nối lại chỉ dùng được trong 45 s server giữ chỗ).
   */
  arcadeReconnect: "brain-rizz:arcade:reconnect",
  /**
   * sessionStorage: ván Arcade đã tính một lần chơi trên tài khoản (CR-029, JSON mảng khoá
   * `<game>:<mã phòng>:<giờ mở ván>`, giữ 50 khoá): F5 rồi nối lại cùng ván không tính thêm.
   */
  arcadeCountedPlays: "brain-rizz:arcade:counted-plays",
  /**
   * sessionStorage: giờ (`Date.now()`, chuỗi số) lần cuối trang Arcade gọi `/healthz` để đánh thức
   * game server sớm (ADR 0021 mục 5); chung cho mọi trang Arcade trong tab, tối đa một lần mỗi 5 phút.
   */
  arcadeWarmup: "brain-rizz:arcade:warmup",
  /**
   * Arcade · Sudoku (CR-030, JSON): kỷ lục + số lần giải theo chế độ × độ khó, ván dở RIÊNG của từng
   * tổ hợp chế độ × độ khó (gồm ghi chú bút chì), lựa chọn lần trước trên màn chọn.
   */
  arcadeSudoku: "brain-rizz:arcade:sudoku",
  /**
   * sessionStorage: ván Sudoku chơi chung đang ở (CR-030, ADR 0021 mục 4, JSON `{ code, mode,
   * difficulty, seed, notes }`): ghi chú bút chì của riêng máy này + tham số ván để F5 vẽ bảng ngay
   * trong lúc nối lại phòng.
   */
  arcadeSudokuCoop: "brain-rizz:arcade:sudoku-coop",
  /**
   * Arcade · Ghép Tranh (CR-031, JSON): kỷ lục + số lần ghép theo tranh × độ khó, ván dở RIÊNG của
   * từng tranh × độ khó (seed + tư thế mọi mảnh), lựa chọn lần trước, Tranh mờ bật/tắt theo độ khó.
   */
  arcadeJigsaw: "brain-rizz:arcade:jigsaw",
  /**
   * sessionStorage: ván Ghép Tranh chơi chung đang ở (CR-031, JSON `{ code, picture, difficulty,
   * seed, pieces }`): F5 vẽ bàn gần nhất ngay trong lúc nối lại phòng.
   */
  arcadeJigsawCoop: "brain-rizz:arcade:jigsaw-coop",
} as const;
