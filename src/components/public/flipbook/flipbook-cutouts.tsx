import { cutoutPathData } from "@/lib/flipbook/cutout-mask";
import type { FlipbookAsset } from "@/lib/flipbook/types";

/**
 * Menampilkan area bolong sampul di layar. Area ini sengaja kosong (bukan
 * foto) karena saat dicetak akan dilubangi. Bentuknya mengikuti mask hasil
 * magic wand, jadi tidak harus kotak. Ekspor PNG memakai bentuk yang sama.
 */
export function FlipbookCutouts({
  asset,
  className = "",
}: {
  asset: FlipbookAsset;
  className?: string;
}) {
  if (asset.cutouts.length === 0 || asset.width <= 0 || asset.height <= 0) {
    return null;
  }

  const hatchId = `flipbook-cutout-hatch-${asset.id}`;
  const strokeWidth = Math.max(1.5, asset.width / 400);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 ${className}`}
    >
      <svg
        viewBox={`0 0 ${asset.width} ${asset.height}`}
        preserveAspectRatio="none"
        className="h-full w-full"
      >
        <defs>
          <pattern
            id={hatchId}
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="8" height="8" fill="#FEF3E2" />
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="8"
              stroke="rgba(191, 49, 49, 0.22)"
              strokeWidth="2"
            />
          </pattern>
        </defs>
        {asset.cutouts.map((cutout, index) => (
          <path
            key={`${asset.id}-cutout-${index}`}
            d={cutoutPathData(cutout)}
            fill={`url(#${hatchId})`}
            stroke="rgba(191, 49, 49, 0.45)"
            strokeWidth={strokeWidth}
            strokeDasharray={`${strokeWidth * 2.5} ${strokeWidth * 1.8}`}
            strokeLinejoin="round"
          />
        ))}
      </svg>
    </div>
  );
}
