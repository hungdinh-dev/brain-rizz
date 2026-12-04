import type { JigsawPicture } from "@brain-rizz/arcade";

/*
 * Tranh ghép (CR-031, ADR 0022 mục 5): mỗi tranh là một file `pictures/<id>.ts` (chuỗi SVG 1200 × 900
 * tự chứa), tải lười thành chunk riêng — trang chỉ tải tranh khi thẻ tranh hiện ra hoặc khi mở ván.
 * Một Blob URL mỗi tranh (dùng cho ảnh thu nhỏ, Tranh mẫu, màn thắng), giữ suốt phiên (tối đa 8).
 */

const modules = import.meta.glob<string>("./pictures/*.ts", { import: "default" });

const svgCache = new Map<JigsawPicture, Promise<string>>();
const urlCache = new Map<JigsawPicture, Promise<string>>();
const ready = new Map<JigsawPicture, string>();

/** Chuỗi SVG của tranh (tải chunk một lần; lỗi tải thì lần sau thử lại). */
export function loadPictureSvg(id: JigsawPicture): Promise<string> {
  let p = svgCache.get(id);
  if (!p) {
    const load = modules[`./pictures/${id}.ts`];
    p = load
      ? load().catch((err: unknown) => {
          svgCache.delete(id);
          throw err;
        })
      : Promise.reject(new Error(`jigsaw: không có tranh ${id}`));
    svgCache.set(id, p);
  }
  return p;
}

/** Blob URL của tranh (dùng cho `<img>`). */
export function loadPictureUrl(id: JigsawPicture): Promise<string> {
  let p = urlCache.get(id);
  if (!p) {
    p = loadPictureSvg(id).then(
      (svg) => {
        const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
        ready.set(id, url);
        return url;
      },
      (err: unknown) => {
        urlCache.delete(id);
        throw err;
      },
    );
    urlCache.set(id, p);
  }
  return p;
}

/** Blob URL đã có sẵn (không tải), để vẽ ngay khỏi nháy khung xương. */
export function pictureUrlNow(id: JigsawPicture): string | null {
  return ready.get(id) ?? null;
}
