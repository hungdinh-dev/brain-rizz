import type { CaseDef, Clue, Fact, PieceId, RoomKind } from "@brain-rizz/arcade";
import type { TFunction } from "i18next";
import type { ArcadeLocaleMessages } from "@/arcade/i18n/vi";

/** Id vụ có tiêu đề + lời dẫn trong i18n (`detective.caseText`). */
type CaseTextId = Extract<keyof ArcadeLocaleMessages["detective"]["caseText"], string>;

/** Tiêu đề vụ (`cases.vi.ts` / `cases.en.ts`). Test kiểm mọi vụ đều có chữ ở cả hai ngôn ngữ. */
export function caseTitle(t: TFunction<"arcade">, caseId: string): string {
  return t(`detective.caseText.${caseId as CaseTextId}.title`);
}

/** Lời dẫn ngắn đầu vụ. */
export function caseIntro(t: TFunction<"arcade">, caseId: string): string {
  return t(`detective.caseText.${caseId as CaseTextId}.intro`);
}

/**
 * Chữ của một vụ, hàm thuần (test được với i18next thật): tên quân (nhân vật dùng
 * `characters.<id>.name` của Brain Rizz qua `tc`, tang vật theo `target`), tên phòng, câu manh mối
 * và câu dữ kiện. Hàng/cột hiển thị từ 1.
 */
export function makeDetectiveText(def: CaseDef, t: TFunction<"arcade">, tc: TFunction) {
  const pieceName = (piece: PieceId): string =>
    piece === "target" ? t(`detective.targets.${def.target}`) : tc(`characters.${piece}.name`);

  /** Tên quân viết hoa chữ đầu, dùng làm nhãn đứng riêng (tang vật vốn viết thường để ghép câu). */
  const pieceLabel = (piece: PieceId): string => {
    const name = pieceName(piece);
    return name.charAt(0).toLocaleUpperCase() + name.slice(1);
  };

  const roomName = (room: RoomKind): string => t(`detective.rooms.${room}`);

  /** "a, b hoặc c" theo ngôn ngữ. */
  const orList = (items: string[]): string => {
    if (items.length <= 1) return items[0] ?? "";
    return t("detective.clue.or", {
      rest: items.slice(0, -1).join(", "),
      last: items[items.length - 1],
    });
  };

  const clueText = (clue: Clue): string => {
    switch (clue.type) {
      case "inRoom":
        return t("detective.clue.inRoom", { room: roomName(clue.room) });
      case "notInRoom":
        return t("detective.clue.notInRoom", { room: roomName(clue.room) });
      case "onItem":
        return t(`detective.clue.onItem.${clue.item}`);
      case "besideItem":
        return t("detective.clue.besideItem", { item: t(`detective.items.${clue.item}`) });
      case "inRow":
        return t("detective.clue.inRow", { row: clue.row + 1 });
      case "inCol":
        return t("detective.clue.inCol", { col: clue.col + 1 });
      case "alone":
        return t("detective.clue.alone");
      case "sameRoomAs":
        return t("detective.clue.sameRoomAs", { piece: pieceName(clue.piece) });
      case "direction":
        return t(`detective.clue.direction.${clue.dir}`, { piece: pieceName(clue.of) });
      case "edge":
        return t("detective.clue.edge");
      case "corner":
        return t("detective.clue.corner");
      case "notBesideItem":
        return t("detective.clue.notBesideItem", { item: t(`detective.items.${clue.item}`) });
      case "notSameRoomAs":
        return t("detective.clue.notSameRoomAs", { piece: pieceName(clue.piece) });
      case "diagonalTo":
        return t("detective.clue.diagonalTo", { piece: pieceName(clue.piece) });
      case "between":
        return t(`detective.clue.between.${clue.axis}`, {
          a: pieceName(clue.a),
          b: pieceName(clue.b),
        });
      case "inRoomOneOf":
        return t("detective.clue.inRoomOneOf", { rooms: orList(clue.rooms.map(roomName)) });
      case "notEdge":
        return t("detective.clue.notEdge");
    }
  };

  const factText = (fact: Fact): string => {
    switch (fact.type) {
      case "roomCount": {
        const room = roomName(fact.room);
        if (fact.count === 0) return t("detective.fact.roomCount.zero", { room });
        if (fact.count === 1) return t("detective.fact.roomCount.one", { room });
        return t("detective.fact.roomCount.many", { room, count: fact.count });
      }
    }
  };

  return { pieceName, pieceLabel, roomName, clueText, factText };
}

export type DetectiveText = ReturnType<typeof makeDetectiveText>;
