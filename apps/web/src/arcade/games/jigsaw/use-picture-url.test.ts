import type { JigsawPicture } from "@brain-rizz/arcade";
import { describe, expect, it } from "vitest";
import { resolvePictureUrl } from "./use-picture-url";

const cache = (entries: Partial<Record<JigsawPicture, string>>) => (id: JigsawPicture) =>
  entries[id] ?? null;

describe("resolvePictureUrl (ảnh thu nhỏ theo đúng tranh đang chọn)", () => {
  it("đổi tranh: không giữ ảnh tranh trước (Chợ nổi → Vườn mèo)", () => {
    const loaded = { id: "floating-market" as const, url: "blob:cho-noi" };
    expect(resolvePictureUrl(loaded, "floating-market", cache({}))).toBe("blob:cho-noi");
    // Tranh mới chưa tải: khung xương, không phải ảnh Chợ nổi.
    expect(resolvePictureUrl(loaded, "cat-garden", cache({}))).toBeNull();
    // Tranh mới đã có sẵn (thẻ khác vừa tải): dùng ngay.
    expect(resolvePictureUrl(loaded, "cat-garden", cache({ "cat-garden": "blob:vuon-meo" }))).toBe(
      "blob:vuon-meo",
    );
  });

  it("đúng tranh nhưng chưa tải: lấy bản đã có sẵn nếu có", () => {
    const empty = { id: "cat-garden" as const, url: null };
    expect(resolvePictureUrl(empty, "cat-garden", cache({}))).toBeNull();
    expect(resolvePictureUrl(empty, "cat-garden", cache({ "cat-garden": "blob:x" }))).toBe(
      "blob:x",
    );
  });
});
