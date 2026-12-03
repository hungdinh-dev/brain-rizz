/**
 * Chữ khu Arcade (CR-028), namespace `arcade`. Chỉ các trang `/arcade/...` nạp file này
 * (`./index.ts`), nên gói đầu của Brain Rizz không chở. Thêm khoá vào đây trước rồi `en.ts`.
 * Tên nhân vật dùng lại `characters.<id>.name` của namespace `common`.
 */
import { CASE_TEXTS_VI } from "./cases.vi";

/**
 * Chữ một vụ (kiểu rộng: `cases.vi.ts` khai `as const`, bản tiếng Anh không cần trùng từng chữ).
 * Phải là `type` chứ không phải `interface`: kiểu khoá của i18next chỉ đi sâu vào object có chỉ mục.
 */
type CaseText = { title: string; intro: string };

export const viArcade = {
  shell: {
    brainRizz: "Brain Rizz",
    brainRizzAria: "Về trang chính Brain Rizz",
    arcade: "Arcade",
    arcadeAria: "Về khu Arcade",
  },
  hub: {
    title: "Arcade",
    subtitle: "Game suy luận chơi một mình, không đếm ngược, theo nhịp của bạn.",
    /** Đơn vị đếm màn trên thẻ game (manifest chọn `unit`, mặc định `levels`). */
    units: {
      levels: "{{count}} màn",
      cases: "{{count}} vụ",
    },
    size: "Lưới {{size}}×{{size}}",
    sizes: "Lưới {{min}}×{{min}} đến {{max}}×{{max}}",
    progress: "Đã phá {{solved}}/{{total}}",
    progressAria: "Tiến độ {{name}}",
    play: "Chơi",
    more: "Thêm game sắp ra mắt",
  },
  /** Tên + mô tả ngắn từng game, hub đọc qua manifest. */
  games: {
    "chalk-detective": {
      name: "Phá Án",
      desc: "Xếp nghi phạm theo manh mối và dữ kiện, tìm ra thủ phạm của từng vụ.",
    },
  },
  detective: {
    title: "Phá Án",
    subtitle: "Đọc manh mối, xếp mọi người vào bản đồ, rồi chỉ ra thủ phạm.",
    cases: "Các vụ án",
    caseNo: "Vụ {{n}}",
    /** Vụ + tiêu đề trên một dòng (màn phá án). */
    caseLine: "Vụ {{n}} · {{title}}",
    caseAria: "Vụ {{n}}: {{title}}, {{tier}}, lưới {{size}}×{{size}}, {{status}}",
    grid: "{{size}}×{{size}}",
    /** Độ khó của vụ (`CaseDef.tier`, 1–6). */
    tier: {
      "1": "Nhập môn",
      "2": "Dễ",
      "3": "Vừa",
      "4": "Khó",
      "5": "Rất khó",
      "6": "Siêu khó",
    },
    filter: {
      label: "Lọc theo độ khó",
      all: "Tất cả",
      /** Số vụ đã phá trong một nhóm độ khó. */
      groupProgress: "Đã phá {{solved}}/{{total}}",
    },
    /** Thẻ lời dẫn đầu vụ (cột phải trên màn rộng, trong hồ sơ vụ án trên màn hẹp). */
    intro: {
      label: "Lời dẫn vụ án",
    },
    /** Tiêu đề + lời dẫn từng vụ theo id (`case-01`…), viết ở `cases.vi.ts`. */
    caseText: CASE_TEXTS_VI as Record<keyof typeof CASE_TEXTS_VI, CaseText>,
    status: {
      new: "Chưa phá",
      playing: "Đang dở",
      solved: "Đã phá",
    },
    best: "Tốt nhất {{time}}",
    /** Câu hỏi của vụ theo tang vật. */
    mystery: {
      cake: "Ai đã ăn vụng bánh kem?",
      "cookie-jar": "Ai đã lấy hũ bánh quy?",
      trophy: "Ai đã giấu chiếc cúp?",
      "chalk-box": "Ai đã lấy hộp phấn màu?",
      pudding: "Ai đã ăn vụng bánh pudding?",
    },
    /** Tên tang vật, chữ thường để ghép vào câu. */
    targets: {
      cake: "bánh kem",
      "cookie-jar": "hũ bánh quy",
      trophy: "chiếc cúp",
      "chalk-box": "hộp phấn màu",
      pudding: "bánh pudding",
    },
    /** Tên phòng, chữ thường để ghép vào câu (nhãn trên bản đồ tự viết hoa chữ đầu). */
    rooms: {
      living: "phòng khách",
      kitchen: "bếp",
      bedroom: "phòng ngủ",
      bathroom: "phòng tắm",
      garden: "vườn",
      classroom: "lớp học",
      library: "thư viện",
      hall: "sảnh",
      dining: "phòng ăn",
      music: "phòng nhạc",
      attic: "gác mái",
      playroom: "phòng đồ chơi",
      office: "phòng làm việc",
      balcony: "ban công",
      garage: "nhà để xe",
      art: "phòng vẽ",
    },
    /** Tên đồ vật, chữ thường. */
    items: {
      rug: "thảm",
      chair: "ghế",
      bed: "giường",
      sofa: "sofa",
      window: "cửa sổ",
      table: "bàn",
      plant: "cây cảnh",
      shelf: "kệ sách",
      piano: "đàn piano",
    },
    /** Câu manh mối. Hàng/cột hiển thị từ 1. */
    clue: {
      inRoom: "Ở trong {{room}}.",
      notInRoom: "Không ở trong {{room}}.",
      onItem: {
        rug: "Đứng trên thảm.",
        chair: "Ngồi trên ghế.",
        bed: "Ngồi trên giường.",
        sofa: "Ngồi trên sofa.",
        window: "Đứng ở ô cửa sổ.",
        table: "Đứng trên bàn.",
        plant: "Đứng chỗ cây cảnh.",
        shelf: "Đứng chỗ kệ sách.",
        piano: "Đứng chỗ đàn piano.",
      },
      besideItem: "Đứng cạnh {{item}}.",
      inRow: "Ở hàng {{row}}.",
      inCol: "Ở cột {{col}}.",
      alone: "Ở một mình trong phòng.",
      sameRoomAs: "Ở cùng phòng với {{piece}}.",
      direction: {
        north: "Ở một hàng phía trên {{piece}}.",
        south: "Ở một hàng phía dưới {{piece}}.",
        east: "Ở một cột bên phải {{piece}}.",
        west: "Ở một cột bên trái {{piece}}.",
      },
      edge: "Đứng sát mép bản đồ.",
      corner: "Đứng ở góc bản đồ.",
      notBesideItem: "Không đứng cạnh {{item}}.",
      notSameRoomAs: "Không ở cùng phòng với {{piece}}.",
      diagonalTo: "Đứng chéo góc, sát ngay {{piece}}.",
      between: {
        row: "Ở hàng nằm giữa {{a}} và {{b}}.",
        col: "Ở cột nằm giữa {{a}} và {{b}}.",
      },
      inRoomOneOf: "Ở trong {{rooms}}.",
      /** Nối danh sách phòng: "bếp, sảnh hoặc phòng ăn". */
      or: "{{rest}} hoặc {{last}}",
      notEdge: "Không đứng sát mép bản đồ.",
      none: "Không có manh mối riêng: ô còn lại cuối cùng.",
    },
    /** Dữ kiện chung của vụ (`CaseDef.facts`), đếm cả tang vật như một quân. */
    fact: {
      title: "Dữ kiện vụ án",
      roomCount: {
        zero: "Trong {{room}} không có ai, kể cả tang vật.",
        one: "Trong {{room}} có đúng một quân.",
        many: "Trong {{room}} có đúng {{count}} quân.",
      },
      note: "Tang vật cũng tính là một quân.",
    },
    clueState: {
      ok: "Đúng",
      violated: "Sai",
      unknown: "Chưa rõ",
    },
    board: {
      label: "Bản đồ vụ án",
      cell: "Hàng {{row}}, cột {{col}}, {{room}}",
      blocked: "không đứng được",
      marked: "đã gạch",
      conflict: "đang sai",
      /** Phóng to + kéo bản đồ (lưới từ 8×8). */
      zoomIn: "Phóng to bản đồ",
      zoomOut: "Thu nhỏ bản đồ",
    },
    tray: {
      label: "Khay nhân vật",
      hint: "Chọn một quân rồi chạm ô trên bản đồ để đặt.",
      holding: "Đang cầm {{name}}: chạm một ô để đặt.",
      holdingPlaced: "Đang cầm {{name}}: chạm ô khác để đổi chỗ, chạm lại để cất về khay.",
      marking: "Đang đánh dấu: chạm ô trống để gạch ✗ hoặc bỏ gạch.",
      placed: "{{placed}}/{{total}} đã đặt",
      onBoard: "đã đặt",
      selected: "đang cầm",
      putBack: "Cất về khay",
      cluesOf: "Manh mối của {{name}}",
    },
    /** Hồ sơ vụ án (ngăn kéo trên màn hẹp): lời dẫn + dữ kiện + toàn bộ manh mối. */
    caseFile: {
      desc: "Vụ {{n}}. Mở lại hồ sơ bất cứ lúc nào bằng nút sổ tay ở thanh công cụ.",
      back: "Ra bản đồ",
      close: "Đóng hồ sơ",
    },
    clues: {
      title: "Manh mối",
      evidence: "Tang vật",
    },
    actions: {
      mark: "Đánh dấu ✗",
      undo: "Hoàn tác",
      redo: "Làm lại",
      hint: "Gợi ý",
      reset: "Xoá hết",
      howTo: "Cách chơi",
      cases: "Các vụ án",
      timer: "Thời gian",
      caseFile: "Hồ sơ vụ án: lời dẫn và toàn bộ manh mối",
    },
    hint: {
      wrong: "{{name}} đang đứng sai chỗ, nhấc ra thử lại nhé.",
      place: "Thử đặt {{name}} vào hàng {{row}}, cột {{col}}.",
      none: "Không còn gợi ý nào, mọi người đã vào chỗ.",
    },
    accuse: {
      title: "Ai là thủ phạm?",
      desc: "Mọi người đã vào đúng chỗ. Ai là nghi phạm duy nhất ở cùng phòng với {{target}}?",
      pick: "Buộc tội {{name}}",
      wrong: "Không phải {{name}} đâu! Xem lại ai ở cùng phòng với {{target}}.",
    },
    solved: {
      title: "Phá án thành công!",
      culprit: "Thủ phạm chính là {{name}}!",
      time: "Thời gian",
      best: "Tốt nhất",
      newBest: "Kỷ lục mới!",
      next: "Vụ tiếp theo",
      back: "Về danh sách vụ",
      replay: "Chơi lại vụ này",
      allDone: "Bạn đã phá hết các vụ án hiện có!",
    },
    howTo: {
      title: "Cách chơi",
      intro: "Có người đã lấy mất một món đồ. Hãy xếp mọi người vào bản đồ cho đúng.",
      rules: {
        line: "Mỗi hàng và mỗi cột có đúng một quân (nghi phạm hoặc tang vật).",
        blocked:
          "Không ai đứng được trên bàn, cây cảnh, kệ sách, đàn piano. Thảm, ghế, giường, sofa, cửa sổ thì được.",
        clues:
          "Mỗi quân phải đúng mọi manh mối của mình. Vụ có Dữ kiện vụ án thì dữ kiện cũng phải đúng.",
        culprit: "Thủ phạm là nghi phạm duy nhất ở cùng phòng với tang vật.",
      },
      controls:
        "Chạm quân ở khay rồi chạm ô để đặt (hoặc kéo thả). Chạm quân trên bản đồ để nhấc lên. Bật Đánh dấu ✗ để gạch ô đã loại.",
      close: "Đóng",
      gotIt: "Bắt đầu phá án",
    },
  },
};

export type ArcadeLocaleMessages = typeof viArcade;
