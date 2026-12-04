import { chalkDetectiveCoop } from "../chalk-detective/coop";
import { jigsawCoop } from "../jigsaw/coop";
import { sudokuCoop } from "../sudoku/coop";
import type { AnyCoopGameModule } from "./types";

/**
 * Các game Arcade chơi chung được (ADR 0020). Thêm game mới: viết `<game>/coop.ts` theo
 * `CoopGameModule` rồi thêm vào đây — phòng `arcade` của server không phải sửa.
 */
export const COOP_GAMES: Readonly<Record<string, AnyCoopGameModule>> = {
  [chalkDetectiveCoop.id]: chalkDetectiveCoop,
  [sudokuCoop.id]: sudokuCoop,
  [jigsawCoop.id]: jigsawCoop,
};

/** Mô-đun co-op của game `gameId`, hoặc `undefined` nếu game không chơi chung được. */
export function getCoopGame(gameId: string): AnyCoopGameModule | undefined {
  return Object.hasOwn(COOP_GAMES, gameId) ? COOP_GAMES[gameId] : undefined;
}
