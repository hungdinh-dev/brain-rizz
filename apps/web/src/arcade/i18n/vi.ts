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
  /**
   * Phòng chơi chung (CR-029, ADR 0020): phần dùng chung mọi game Arcade — tạo / vào phòng, mã, link
   * mời, người trong phòng, con trỏ. Chữ riêng của từng game nằm trong khoá của game đó.
   */
  coop: {
    play: "Chơi cùng bạn",
    playAria: "Chơi cùng bạn: tạo phòng cho vụ này rồi mời bạn vào",
    creating: "Đang tạo phòng…",
    joining: "Đang vào phòng {{code}}…",
    room: "Phòng chơi chung",
    roomAria: "Phòng {{code}}, {{count}} người. Mở khung phòng",
    code: "Mã phòng",
    inviteLink: "Link mời",
    copyLink: "Chép link",
    copied: "Đã chép link mời!",
    copyFailed: "Trình duyệt không cho chép tự động: link đã được chọn sẵn, hãy tự sao chép nhé.",
    share: "Gửi link",
    shareText: "Vào chơi cùng mình nhé! Mã phòng {{code}}",
    players: "Người trong phòng ({{count}}/{{max}})",
    you: "(bạn)",
    host: "Chủ phòng",
    offline: "Mất kết nối",
    leave: "Rời phòng",
    close: "Đóng",
    reconnecting: "Mất kết nối, đang nối lại phòng…",
    cursorsHint: "Con trỏ của bạn hiện cho cả phòng khi rê chuột hoặc kéo quân.",
    join: {
      title: "Chơi cùng bạn",
      label: "Mã phòng",
      placeholder: "VD: AB2C",
      submit: "Vào phòng",
      invalid: "Mã phòng gồm 4 ký tự.",
    },
    name: {
      title: "Bạn tên gì?",
      desc: "Tên này hiện cho bạn cùng phòng và cạnh con trỏ của bạn.",
      label: "Tên của bạn",
      submit: "Vào phòng",
      cancel: "Để sau",
    },
    /** Lý do không tạo / vào được phòng (`ArcadeJoinFailure`, trừ `cancelled`) + mất phòng. */
    errors: {
      "not-found": "Không tìm thấy phòng {{code}}. Kiểm tra lại mã, hoặc phòng đã đóng.",
      "wrong-game": "Mã {{code}} không phải phòng của game này.",
      full: "Phòng {{code}} đã đủ người.",
      "create-failed": "Không tạo được phòng. Thử lại sau nhé.",
      "join-failed": "Không vào được phòng {{code}}. Thử lại sau nhé.",
      network: "Không kết nối được máy chủ trò chơi. Kiểm tra mạng rồi thử lại.",
      lost: "Mất kết nối với phòng. Bạn đang chơi một mình.",
    },
    /** Lệnh bị server từ chối (`ArcadeErrorCode`). */
    commandErrors: {
      invalid: "Lệnh không hợp lệ.",
      "not-host": "Chỉ chủ phòng làm được việc này.",
      "bad-phase": "Ván chưa mở hoặc đã xong.",
      "too-few-players": "Chưa đủ người để mở ván.",
      rejected: "Không làm được lúc này.",
    },
    /** Người chơi không rõ tên (vừa rời phòng). */
    someone: "Một bạn",
  },
  hub: {
    title: "Arcade",
    subtitle:
      "Game suy luận không đếm ngược: chơi một mình theo nhịp của bạn, hoặc rủ bạn bè vào cùng phá án.",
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
    /** Mảnh giấy ghi chú đầu khu thẻ: câu hỏi của vụ + lời dẫn + dữ kiện vụ án. */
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
    /**
     * Khu thẻ nghi phạm (CR-029): mỗi quân một ảnh dán + bong bóng manh mối, kéo thẳng lên bản đồ.
     * Dòng trạng thái (đang cầm / đánh dấu / gợi ý) đọc cho trình đọc màn hình.
     */
    deck: {
      label: "Hồ sơ nghi phạm",
      hint: "Kéo thẻ lên bản đồ, hoặc chạm thẻ rồi chạm một ô.",
      holding: "Đang cầm {{name}}: chạm một ô để đặt.",
      holdingPlaced: "Đang cầm {{name}}: chạm ô khác để đổi chỗ, chạm lại thẻ để cất về.",
      marking: "Đang đánh dấu: chạm ô trống để gạch ✗ hoặc bỏ gạch.",
      placed: "{{placed}}/{{total}} đã đặt",
      putBack: "Cất về",
      /** Nhãn trên thẻ tang vật. */
      evidence: "Tang vật",
      /** Con dấu trên ảnh thủ phạm sau khi phá án. */
      culprit: "Thủ phạm",
      /** Thẻ đã đặt: vị trí trên bản đồ (bản ngắn cho thẻ nhỏ trên điện thoại). */
      at: "Hàng {{row}}, cột {{col}}",
      atShort: "H{{row}} · C{{col}}",
      notPlaced: "chưa đặt",
      selected: "đang cầm",
      /** Nhãn đọc của thẻ: các câu manh mối kèm trạng thái. */
      clues: "Manh mối: {{list}}",
      clueWithState: "{{text}} ({{state}})",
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
    /** Phá Án chơi chung (CR-029). */
    coop: {
      /** Mã lỗi của mô-đun co-op (`CHALK_DETECTIVE_COOP_ERRORS`) + `internal` của server. */
      reasons: {
        solved: "Vụ này đã phá xong rồi.",
        "unknown-piece": "Quân này không có trong vụ.",
        "out-of-board": "Ô này nằm ngoài bản đồ.",
        "not-ready": "Chưa xếp đúng hết mọi người nên chưa buộc tội được.",
        "not-suspect": "Đây không phải nghi phạm của vụ.",
        "already-accused": "Người này đã bị buộc tội sai rồi.",
        "unknown-case": "Không tìm thấy vụ án này.",
        internal: "Máy chủ gặp lỗi, thử lại nhé.",
      },
      /** Thông báo ngắn theo sự kiện của phòng. */
      events: {
        start: "{{name}} đã mở {{case}}.",
        reset: "{{name}} đã xoá hết bản đồ.",
        wrong: "{{name}} buộc tội sai {{piece}}.",
        solved: "Cả nhóm đã phá án!",
        solvedBy: "{{name}} đã chỉ ra thủ phạm.",
      },
      sharedTime: "Thời gian cả nhóm",
      solvedBy: "Người buộc tội đúng: {{name}}",
      next: "Mở vụ tiếp theo",
      replay: "Chơi lại vụ này",
      pick: "Chọn vụ khác",
      waitHost: "Chờ chủ phòng mở vụ mới…",
      sending: "Đang gửi…",
      changeCase: "Đổi vụ",
      /** Hỏi lại trước khi "Xoá hết" (chơi chung không có Hoàn tác). */
      resetConfirm: {
        title: "Xoá hết bản đồ?",
        body: "Mọi quân và dấu ✗ trên bản đồ sẽ bị xoá cho cả phòng. Chơi chung không có Hoàn tác.",
        confirm: "Xoá hết",
        cancel: "Giữ lại",
      },
      /** Danh sách vụ khi đang ở phòng. */
      browse: {
        title: "Đang ở phòng {{code}}",
        playing: "Cả phòng đang chơi {{case}}.",
        lobby: "Phòng chưa mở vụ nào.",
        host: "Chọn một vụ để cả phòng cùng chơi.",
        guest: "Chỉ chủ phòng chọn được vụ.",
        back: "Về vụ đang chơi",
      },
      hostOnly: "Chỉ chủ phòng chọn được vụ.",
      joinHint: "Mở một vụ rồi bấm “Chơi cùng bạn” để tạo phòng và mời bạn vào cùng phá.",
    },
    /** Thống kê theo tài khoản (chỉ hiện khi đã đăng nhập). */
    stats: {
      label: "Thống kê của bạn",
      since: "Chơi từ {{date}}",
      solved: "Đã phá {{count}} vụ",
      coop: "{{count}} lần phá cùng bạn",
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
        "Kéo thẻ nghi phạm lên bản đồ (hoặc chạm thẻ rồi chạm ô để đặt). Chạm quân trên bản đồ để nhấc lên. Bật Đánh dấu ✗ để gạch ô đã loại.",
      close: "Đóng",
      gotIt: "Bắt đầu phá án",
    },
  },
};

export type ArcadeLocaleMessages = typeof viArcade;
