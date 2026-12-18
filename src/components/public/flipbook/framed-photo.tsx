"use client"

/* eslint-disable @next/next/no-img-element */

import { useState } from "react"

import { AspectFit } from "@/components/public/flipbook/aspect-fit";
import {
  FLIPBOOK_FRAME_HEIGHT,
  FLIPBOOK_FRAME_WIDTH,
} from "@/lib/flipbook/constants";
import type { FlipbookAsset } from "@/lib/flipbook/types";
import { getSlotTransform } from "@/lib/frames/rotation";

/**
 * Foto dengan overlay frame di atasnya. Dipakai di halaman flipbook, viewer,
 * dan thumbnail supaya semua pratinjau menampilkan frame yang sama.
 *
 * Foto ditampilkan bersamaan dengan overlay yang selesai dimuat supaya tidak
 * sempat terlihat sebagai kotak foto mentah tanpa frame.
 */
export function FramedPhoto({
  photo,
  asset,
}: {
  photo: string;
  asset: FlipbookAsset;
}) {
  const width = asset.width > 0 ? asset.width : FLIPBOOK_FRAME_WIDTH;
  const height = asset.height > 0 ? asset.height : FLIPBOOK_FRAME_HEIGHT;
  const [loadedOverlayUrl, setLoadedOverlayUrl] = useState<string | null>(null);
  const overlayReady = loadedOverlayUrl === asset.imageUrl;

  return (
    <div className="h-full w-full bg-[#FEF3E2]">
      <AspectFit ratio={width / height} boxClassName="bg-[#FFFBF3]">
        <span
          aria-hidden="true"
          className={`absolute inset-0 block transition-opacity duration-150 ${
            overlayReady ? "opacity-100" : "opacity-0"
          }`}
        >
          {asset.slots.length > 0 ? (
            asset.slots.map((slot, index) => (
              <span
                key={`${asset.id}-slot-${index}`}
                className="absolute overflow-hidden"
                style={{
                  left: `${(slot.x / width) * 100}%`,
                  top: `${(slot.y / height) * 100}%`,
                  width: `${(slot.w / width) * 100}%`,
                  height: `${(slot.h / height) * 100}%`,
                  transform: getSlotTransform(slot),
                  transformOrigin: "center",
                }}
              >
                <img
                  key={photo}
                  src={photo}
                  alt=""
                  draggable={false}
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              </span>
            ))
          ) : (
            <img
              key={photo}
              src={photo}
              alt=""
              draggable={false}
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}
        </span>
        {/* Key per URL: ganti frame berarti elemen gambar baru, jadi overlay
         * lama tidak pernah tertinggal tergambar di atas foto. */}
        <img
          key={asset.imageUrl}
          src={asset.imageUrl}
          alt=""
          draggable={false}
          decoding="async"
          onLoad={() => setLoadedOverlayUrl(asset.imageUrl)}
          onError={() => setLoadedOverlayUrl(asset.imageUrl)}
          className="absolute inset-0 z-10 h-full w-full object-cover"
        />
      </AspectFit>
    </div>
  );
}