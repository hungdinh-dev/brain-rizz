import type { PieceId, TargetKind } from "@brain-rizz/arcade";
import { Character, type Mood } from "@/components/characters";
import { cn } from "@/lib/utils";
import { TargetArt } from "../art";

interface PieceTokenProps {
  piece: PieceId;
  target: TargetKind;
  mood?: Mood;
  /** Cạnh (px) khi đứng riêng; trong ô bản đồ thì `fill` để giãn theo ô. */
  size?: number;
  /** Giãn đầy khung cha (ô bản đồ, bóng kéo). */
  fill?: boolean;
  animated?: boolean;
  className?: string;
}

/** Một quân: nhân vật Brain Rizz (nghi phạm) hoặc hình tang vật. Chỉ trang trí, tên ở nhãn cha. */
export function PieceToken({
  piece,
  target,
  mood = "idle",
  size = 44,
  fill = false,
  animated = false,
  className,
}: PieceTokenProps) {
  if (piece === "target") {
    return (
      <span
        className={cn("block", fill ? "size-full" : undefined, className)}
        style={fill ? undefined : { width: size, height: size }}
      >
        <TargetArt kind={target} className="size-full" />
      </span>
    );
  }
  return (
    <Character
      id={piece}
      mood={mood}
      size={size}
      animated={animated}
      className={cn("block", fill && "size-full [&_svg]:size-full", className)}
    />
  );
}
