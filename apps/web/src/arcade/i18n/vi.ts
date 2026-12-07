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
    cursorsHint: "Cả phòng thấy con trỏ của bạn khi bạn rê chuột hoặc chạm vào màn chơi.",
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
    /** Tiêu đề tab + kết quả tìm kiếm (SEO, CR-032); ArcadeShell thêm " · Brain Rizz". */
    docTitle: "Arcade — Sudoku, Ghép tranh, Phá án online miễn phí",
    subtitle:
      "Game suy luận không đếm ngược: chơi một mình theo nhịp của bạn, hoặc rủ bạn bè vào cùng phá án.",
    /** Đơn vị đếm màn trên thẻ game (manifest chọn `unit`, mặc định `levels`). */
    units: {
      levels: "{{count}} màn",
      cases: "{{count}} vụ",
    },
    size: "Lưới {{size}}×{{size}}",
    sizes: "Lưới {{min}}×{{min}} đến {{max}}×{{max}}",
    /** Chữ tiến độ trên thẻ game (manifest chọn `progress`, mặc định `solved`). */
    progress: {
      solved: "Đã phá {{solved}}/{{total}}",
      assembled: "Đã ghép {{solved}}/{{total}}",
    },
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
    sudoku: {
      name: "Sudoku",
      desc: "Điền 1–9 không trùng hàng, cột, khối. Cổ điển hoặc Killer, chơi cùng bạn thấy con trỏ của nhau.",
    },
    jigsaw: {
      name: "Ghép Tranh",
      desc: "Kéo mảnh vào bảng, mảnh đúng chỗ tự hít vào. Ghép cùng bạn, thấy bạn đang cầm mảnh nào.",
    },
  },
  detective: {
    title: "Phá Án",
    /** Tiêu đề tab + kết quả tìm kiếm (SEO, CR-032); ArcadeShell thêm " · Brain Rizz". */
    docTitle: "Phá Án — game suy luận, tìm thủ phạm online",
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
  /**
   * Sudoku (CR-030, ui-ux 6.14): màn chọn chế độ + độ khó, màn chơi (một mình / chơi chung), hộp
   * Cách chơi, màn thắng. Dùng lại `coop.join.*`, `coop.errors.*`, `coop.commandErrors.*`.
   */
  sudoku: {
    title: "Sudoku",
    /** Tiêu đề tab + kết quả tìm kiếm (SEO, CR-032); ArcadeShell thêm " · Brain Rizz". */
    docTitle: "Sudoku — chơi online miễn phí, Cổ điển & Killer",
    subtitle: "Cổ điển và Killer, 4 độ khó. Chơi một mình hoặc cùng bạn, thấy con trỏ của nhau.",
    /** Chế độ · độ khó trên một dòng ("Killer · Khó"). */
    line: "{{mode}} · {{difficulty}}",
    lineCoop: "{{mode}} · {{difficulty}} · chơi cùng bạn",
    back: "Về màn chọn",
    howToAria: "Cách chơi",
    timer: "Thời gian",
    /** Đồng hồ khi chưa biết giờ mở ván (F5 trong phòng, chờ state phòng). */
    timerUnknown: "--:--",
    mode: {
      label: "Chế độ",
      classic: "Cổ điển",
      classicDesc: "Mỗi hàng, cột và khối 3×3 đều có đủ 1–9.",
      classicShort: "Hàng, cột, khối đều đủ 1–9.",
      killer: "Killer",
      killerDesc: "Thêm lồng nét đứt: số trong lồng cộng đúng tổng ở góc.",
      killerShort: "Thêm lồng: cộng đúng tổng ở góc.",
    },
    /** Tên độ khó theo `SUDOKU_DIFFICULTY_SLUGS`. */
    difficulty: {
      label: "Độ khó",
      easy: "Dễ",
      medium: "Vừa",
      hard: "Khó",
      expert: "Chuyên gia",
      aria: "{{name}}, mức {{level}} trên 4, {{meta}}",
    },
    record_one: "Kỷ lục {{time}} · {{count}} ván",
    record_other: "Kỷ lục {{time}} · {{count}} ván",
    unsolved: "Chưa giải",
    loadingRecord: "Đang tải kỷ lục",
    play: "Chơi {{mode}} · {{difficulty}}",
    shortcuts: {
      label: "Phím tắt",
      fill: "1–9: điền số",
      note: "Shift + số: ghi chú",
      notes: "N: bật ghi chú",
      move: "Mũi tên: di chuyển",
      erase: "Del: xoá",
      hint: "H: gợi ý",
      undo: "Ctrl + Z: hoàn tác",
    },
    resume: {
      tag: "Ván đang dở",
      meta: "{{time}} · còn {{count}} ô",
      continue: "Tiếp tục",
      aria: "Tiếp tục ván {{line}} đang dở",
    },
    /** Hỏi lại khi bấm "Chơi" mà tổ hợp chế độ × độ khó đó còn ván dở. */
    overwrite: {
      title: "Bắt đầu ván mới?",
      body: "Ván {{line}} đang dở ({{time}}, còn {{count}} ô) sẽ bị thay bằng một ván mới.",
      confirm: "Ván mới",
      cancel: "Giữ ván cũ",
    },
    coop: {
      create: "Chơi cùng bạn",
      createAria: "Chơi cùng bạn: mở phòng {{line}} rồi mời bạn vào",
      invite: "Chơi cùng bạn",
      inviteAria: "Chơi cùng bạn: mở phòng với bảng này rồi mời bạn vào giải tiếp",
      max: "tối đa 4",
      creating: "Đang tạo phòng…",
      haveCode: "Có mã phòng?",
      joining: "Đang vào phòng {{code}}…",
      newGame: "Ván mới cho cả phòng",
      pickOther: "Chọn ván khác",
      resetBoard: "Xoá hết bảng",
      waitHost: "Chờ chủ phòng mở ván mới…",
      hostOnly: "Chỉ chủ phòng mở được ván mới.",
      /** "Thử lại" sau khi mất phòng mà phòng cũ đã đóng: mở phòng mới mang theo bảng. */
      newRoom:
        "Phòng {{old}} đã đóng. Đã mở phòng mới {{code}} với bảng của bạn, gửi lại mã cho bạn bè nhé.",
      resetConfirm: {
        title: "Xoá hết bảng?",
        body: "Mọi số đã điền sẽ bị xoá cho cả phòng (đồng hồ, số lỗi, số gợi ý giữ nguyên). Chơi chung không có Hoàn tác.",
        confirm: "Xoá hết",
        cancel: "Giữ lại",
      },
      newConfirm: {
        title: "Mở ván mới cho cả phòng?",
        body: "Bảng đang giải sẽ được thay bằng một ván {{line}} mới cho mọi người.",
        confirm: "Ván mới",
        cancel: "Chơi tiếp",
      },
      /** Màn chọn khi đang ở phòng (chủ phòng chọn ván khác). */
      browse: {
        title: "Đang ở phòng {{code}}",
        playing: "Cả phòng đang chơi {{line}}.",
        lobby: "Phòng chưa mở ván nào.",
        host: "Chọn chế độ, độ khó rồi mở ván cho cả phòng.",
        guest: "Chỉ chủ phòng chọn được ván.",
        back: "Về ván đang chơi",
        start: "Mở ván {{line}} cho cả phòng",
      },
      events: {
        start: "{{name}} đã mở ván {{line}}.",
        reset: "{{name}} đã xoá hết bảng.",
      },
      /** Lệnh bị từ chối (`SUDOKU_ERRORS` + `internal` của server). */
      reasons: {
        solved: "Ván này đã giải xong.",
        given: "Ô này là số cho sẵn.",
        locked: "Ô này đã điền đúng rồi.",
        invalid: "Lệnh không hợp lệ.",
        internal: "Máy chủ gặp lỗi, thử lại nhé.",
      },
      players: "Người chơi trong phòng",
      at: "Hàng {{row}}, cột {{col}}",
      nowhere: "Chưa chọn ô",
      filled_one: "{{count}} ô",
      filled_other: "{{count}} ô",
      cellsLabel: "Số ô mỗi người điền",
    },
    stats: {
      label: "Thống kê của bạn",
      loading: "Đang tải thống kê",
      solved: "ván đã giải",
      plays: "lần chơi",
      coop: "ván chơi chung",
      signIn: "Đăng nhập để lưu kỷ lục và thống kê trên mọi máy.",
      signInAction: "Đăng nhập",
    },
    howTo: {
      title: "Cách chơi Sudoku",
      intro: "Điền kín bảng 9×9. Mỗi bảng chỉ có một lời giải.",
      row: "Mỗi hàng có đủ số 1–9, không số nào lặp lại.",
      column: "Mỗi cột cũng có đủ 1–9, không lặp.",
      box: "Mỗi khối 3×3 (viền đậm) cũng có đủ 1–9.",
      killerSum: "Killer: các số trong một lồng nét đứt cộng lại bằng số nhỏ ở góc lồng.",
      killerUnique: "Killer: trong một lồng không có số nào lặp lại.",
      controls:
        "Chạm một ô rồi chạm số để điền. Bật Ghi chú để viết số nhỏ bằng bút chì. Máy tính: gõ 1–9, Shift + số để ghi chú, mũi tên để di chuyển, Ctrl + Z để hoàn tác.",
      close: "Đóng",
      ok: "Đã hiểu",
    },
    tools: {
      label: "Công cụ",
      undo: "Hoàn tác",
      erase: "Xoá",
      notes: "Ghi chú",
      on: "Bật",
      off: "Tắt",
      hint: "Gợi ý",
      autoNotes: "Tự ghi",
      autoNotesAria: "Ghi chú tự động: ghi mọi số còn có thể vào các ô trống",
    },
    mistakes_one: "{{count}} lỗi",
    mistakes_other: "{{count}} lỗi",
    left_one: "Còn {{count}} ô",
    left_other: "Còn {{count}} ô",
    mistakesLabel: "lỗi",
    hintsUsed: "gợi ý",
    emptyCells: "ô trống",
    key: "Điền số {{n}}, còn {{left}}",
    keyNote: "Ghi chú số {{n}}, còn {{left}}",
    pad: "Bàn phím số",
    board: "Bảng Sudoku 9 × 9",
    cell: {
      label: "Hàng {{row}}, cột {{col}}",
      empty: "trống",
      given: "cho sẵn",
      wrong: "sai",
      notes: "ghi chú {{list}}",
      cage: "lồng tổng {{sum}}",
      peer: "{{name}} đang chọn",
    },
    connecting: "Đang nối phòng… Bạn cứ xem bảng và ghi chú trước.",
    error: {
      title: "Không vào được phòng {{code}}",
      titleNoCode: "Không tạo được phòng",
      kept: "Bảng và các số bạn đã điền vẫn còn trên máy này.",
      retry: "Thử lại",
      solo: "Chơi một mình",
    },
    win: {
      solo: "Giải xong!",
      team: "Cả nhóm giải xong!",
      newRecord: "Kỷ lục mới",
      time: "thời gian",
      mistakes: "lỗi",
      hints: "gợi ý",
      oldRecord: "kỷ lục cũ {{time}}",
      meta: "{{line}} · {{time}} · {{mistakes}} lỗi · {{hints}} gợi ý",
      again: "Ván mới",
      select: "Màn chọn",
    },
    /** Đọc cho trình đọc màn hình (`aria-live`). */
    live: {
      mistake: "Số {{n}} ở hàng {{row}}, cột {{col}} sai.",
      hint: "Gợi ý: hàng {{row}}, cột {{col}} là {{n}}.",
      solved: "Giải xong bảng Sudoku!",
    },
  },
  /** Ghép Tranh (CR-031, ui-ux 6.15). */
  jigsaw: {
    title: "Ghép Tranh",
    /** Tiêu đề tab + kết quả tìm kiếm (SEO, CR-032); ArcadeShell thêm " · Brain Rizz". */
    docTitle: "Ghép Tranh — trò ghép hình jigsaw online miễn phí",
    subtitle: "8 bức tranh, 4 cỡ cắt từ 12 đến 108 mảnh. Ghép một mình hoặc cùng bạn.",
    /** Dòng nhỏ trên tên tranh ở màn chơi: "Khó · 70 mảnh". */
    line: "{{size}} · {{count}} mảnh",
    lineCoop: "{{size}} · {{count}} mảnh · chơi cùng bạn",
    /** Tranh · số mảnh trên một dòng ("Rừng nấm · Khó"). */
    pair: "{{picture}} · {{size}}",
    back: "Về màn chọn",
    howToAria: "Cách chơi",
    timer: "Thời gian",
    timerUnknown: "--:--",
    /** Tên tranh theo `JIGSAW_PICTURES`. */
    pictures: {
      label: "Chọn tranh",
      done: "Đã ghép {{count}}/8",
      loading: "Đang tải tranh…",
      aria: "{{name}}, {{meta}}",
      "lantern-street": "Phố đèn lồng",
      "floating-market": "Chợ nổi",
      "cat-garden": "Vườn mèo",
      "mascot-picnic": "Não Rizz đi picnic",
      "coral-reef": "Rạn san hô",
      "night-city": "Thành phố đêm",
      "space-trip": "Du hành vũ trụ",
      "mushroom-forest": "Rừng nấm",
    },
    /** Số mảnh theo `JIGSAW_DIFFICULTY_SLUGS`. */
    size: {
      label: "Số mảnh",
      pieces: "{{count}} mảnh",
      easy: "Dễ",
      medium: "Vừa",
      hard: "Khó",
      expert: "Chuyên gia",
      rotates: "có xoay",
      grid: "{{name}} · {{cols}}×{{rows}}",
      aria: "{{count}} mảnh, {{name}}, lưới {{cols}}×{{rows}}",
      ariaRotates: "{{count}} mảnh, {{name}}, lưới {{cols}}×{{rows}}, có xoay mảnh",
    },
    record: "Kỷ lục {{time}}",
    unsolved: "Chưa ghép",
    solvedTag: "Đã ghép",
    loadingRecord: "Đang tải kỷ lục",
    play: "Chơi",
    playAria: "Chơi {{summary}}",
    summary: "{{picture}} · {{size}} · {{count}} mảnh",
    shortcuts: {
      label: "Phím tắt",
      keys: "Tab · Enter · mũi tên: chơi bằng phím",
      rotate: "R: xoay (Chuyên gia)",
      zoom: "+ / − / 0: phóng, thu, vừa màn",
      tools: "G · P · E: tranh mờ, tranh mẫu, chỉ viền",
      pan: "Space + kéo: lướt bàn",
    },
    resume: {
      tag: "Ván đang dở",
      meta: "{{time}} · {{placed}}/{{count}} mảnh",
      continue: "Tiếp tục",
      aria: "Tiếp tục ghép {{line}}",
    },
    /** Hỏi lại khi bấm "Chơi" mà tranh × số mảnh đó còn ván dở. */
    overwrite: {
      title: "Bắt đầu ván mới?",
      body: "Ván {{line}} đang dở ({{time}}, {{placed}}/{{count}} mảnh) sẽ bị thay bằng một ván mới.",
      confirm: "Ván mới",
      cancel: "Giữ ván cũ",
    },
    tools: {
      label: "Công cụ",
      ghost: "Tranh mờ",
      reference: "Tranh mẫu",
      edges: "Chỉ mảnh viền",
      edgesShort: "Chỉ viền",
      rotate: "Xoay",
      rotateAria: "Xoay mảnh đang chọn 90°",
      reset: "Rải lại",
      on: "Bật",
      zoomIn: "Phóng to",
      zoomOut: "Thu nhỏ",
      fit: "Vừa màn",
      zoom: "Mức phóng {{pct}}%",
      closeReference: "Đóng tranh mẫu",
      key: "Phím {{key}}",
    },
    progress: "{{placed}}/{{count}} mảnh",
    progressAria: "Đã ghép {{placed}} trên {{count}} mảnh",
    /** Chip mép bàn: mảnh nằm ngoài khung nhìn. */
    offscreen: {
      short: "{{count}} mảnh",
      left: "Còn {{count}} mảnh bên trái, chạm để lướt tới",
      right: "Còn {{count}} mảnh bên phải, chạm để lướt tới",
      below: "Còn {{count}} mảnh phía dưới, chạm để lướt tới",
    },
    reset: {
      title: "Rải lại bàn?",
      body: "Mọi mảnh về chỗ rải ban đầu, đồng hồ vẫn chạy.",
      bodyCoop:
        "Mọi mảnh về chỗ rải ban đầu cho cả phòng, đồng hồ vẫn chạy. Chơi chung không có Hoàn tác.",
      confirm: "Rải lại",
      cancel: "Chơi tiếp",
    },
    /** Nhãn bàn (`role="application"`) và nhãn nhóm khi Tab tới. */
    table:
      "Bàn ghép tranh, {{count}} mảnh. Tab chọn nhóm, Enter nhấc và thả, mũi tên di chuyển, R xoay",
    tableNoRotate:
      "Bàn ghép tranh, {{count}} mảnh. Tab chọn nhóm, Enter nhấc và thả, mũi tên di chuyển",
    piece: {
      edge: "Mảnh viền",
      inner: "Mảnh giữa",
      group: "Nhóm {{count}} mảnh",
      groupEdge: "Nhóm {{count}} mảnh, có mảnh viền",
      peer: "{{name}} đang cầm nhóm này",
    },
    /** Đọc cho trình đọc màn hình (`aria-live`). */
    live: {
      // Tiếng Việt không có số ít/số nhiều (i18next luôn chọn `_other`): tách khoá theo cỡ nhóm.
      picked: "Đã nhấc một mảnh",
      pickedGroup: "Đã nhấc nhóm {{count}} mảnh",
      placed: "Đã ghép, {{placed}}/{{count}}",
      joined: "Dính với {{count}} mảnh",
      rotated: "Xoay {{deg}}°",
      solved: "Ghép xong bức tranh!",
      reset: "Bàn đã rải lại.",
    },
    howTo: {
      title: "Cách chơi Ghép Tranh",
      intro: "Ghép đủ mảnh để hiện lại bức tranh.",
      drag: "Kéo mảnh từ quanh bàn vào bảng.",
      snap: "Thả gần đúng chỗ là mảnh tự hít vào.",
      group: "Hai mảnh đúng cạnh nhau dính thành nhóm, kéo một mảnh là kéo cả nhóm.",
      rotate: "Chuyên gia: chạm mảnh để xoay, nhấn giữ để xoay ngược.",
      expert: "Chuyên gia",
      tips: "Bật Tranh mờ để thấy tranh trên bảng, Chỉ viền để lọc mảnh viền. Máy tính: Tab chọn nhóm, Enter nhấc / thả, mũi tên di chuyển, R xoay.",
      resetHint: "Muốn xếp lại từ đầu?",
      ok: "Đã hiểu",
      close: "Đóng",
    },
    hint: {
      touch: "Kéo mảnh vào bảng. Chụm hai ngón để phóng to, kéo chỗ trống để xem chỗ khác.",
      mouse: "Kéo mảnh vào bảng. Ctrl + lăn chuột để phóng to, kéo chỗ trống để xem chỗ khác.",
    },
    connecting: "Đang nối phòng… Bạn cứ xem bàn trước.",
    error: {
      title: "Không vào được phòng {{code}}",
      titleNoCode: "Không tạo được phòng",
      kept: "Bàn ghép hiện tại vẫn còn trên máy này.",
      retry: "Thử lại",
      solo: "Chơi một mình",
      loadPicture: "Không tải được tranh",
      loadPictureBody: "Kiểm tra mạng rồi thử lại nhé.",
    },
    win: {
      solo: "Ghép xong!",
      team: "Cả nhóm ghép xong!",
      newRecord: "Kỷ lục mới",
      time: "thời gian",
      moves: "lần thả",
      oldRecord: "Kỷ lục cũ {{time}}",
      meta: "{{picture}} · {{count}} mảnh",
      again: "Chơi lại",
      other: "Tranh khác",
    },
    stats: {
      label: "Thống kê của bạn",
      loading: "Đang tải thống kê",
      solved: "tranh đã ghép",
      plays: "lần chơi",
      coop: "ván chơi chung",
      signIn: "Đăng nhập để lưu kỷ lục và thống kê trên mọi máy.",
      signInAction: "Đăng nhập",
    },
    coop: {
      create: "Chơi cùng bạn",
      createAria: "Chơi cùng bạn: mở phòng {{summary}} rồi mời bạn vào",
      invite: "Chơi cùng bạn",
      inviteAria: "Chơi cùng bạn: mở phòng với bàn này rồi mời bạn vào ghép tiếp",
      max: "tối đa 4",
      creating: "Đang tạo…",
      haveCode: "Có mã phòng?",
      newGame: "Ván mới cho cả phòng",
      pickOther: "Chọn tranh khác",
      resetBoard: "Rải lại bàn",
      waitHost: "Chờ chủ phòng mở ván mới…",
      hostOnly: "Chỉ chủ phòng mở được ván mới.",
      /** "Thử lại" sau khi mất phòng mà phòng cũ đã đóng: mở phòng mới mang theo bàn. */
      newRoom:
        "Phòng {{old}} đã đóng. Đã mở phòng mới {{code}} với bàn của bạn, gửi lại mã cho bạn bè nhé.",
      newConfirm: {
        title: "Mở ván mới cho cả phòng?",
        body: "Bàn đang ghép sẽ được thay bằng ván {{line}} mới cho mọi người.",
        confirm: "Ván mới",
        cancel: "Ghép tiếp",
      },
      /** Màn chọn khi đang ở phòng (chủ phòng chọn ván khác). */
      browse: {
        title: "Đang ở phòng {{code}}",
        playing: "Cả phòng đang ghép {{line}}.",
        lobby: "Phòng chưa mở ván nào.",
        host: "Chọn tranh, số mảnh rồi mở ván cho cả phòng.",
        guest: "Chỉ chủ phòng chọn được ván.",
        back: "Về bàn đang ghép",
        start: "Mở ván cho cả phòng",
      },
      events: {
        start: "{{name}} đã mở ván {{line}}.",
        reset: "{{name}} đã rải lại bàn.",
      },
      /** Lệnh bị từ chối (`JIGSAW_ERRORS` + `internal` của server). */
      reasons: {
        solved: "Bức tranh đã ghép xong.",
        "no-group": "Nhóm mảnh này vừa đổi, thử lại nhé.",
        placed: "Mảnh này đã vào bảng rồi.",
        "no-rotate": "Mức này không xoay mảnh.",
        invalid: "Lệnh không hợp lệ.",
        internal: "Máy chủ gặp lỗi, thử lại nhé.",
      },
      players: "Người chơi trong phòng",
      holding: "Đang cầm mảnh",
      idle: "Đang xem bàn",
      placed_one: "{{count}} mảnh",
      placed_other: "{{count}} mảnh",
      piecesLabel: "Số mảnh mỗi người ghép",
    },
  },
};

export type ArcadeLocaleMessages = typeof viArcade;
