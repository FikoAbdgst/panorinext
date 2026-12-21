import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { BoothClient } from "@/components/public/booth/booth-client";
import type { BoothFrameOption } from "@/lib/booth/types";
import { FRAME_STANDARD_SIZE } from "@/lib/constants";
import {
  getApprovedTransaction,
  getFrameById,
  listCatalogFrames,
} from "@/lib/frames/queries";
import { getFramePublicUrl } from "@/lib/frames/url";
import { listPremiumFrames } from "@/lib/packs/queries";
import {
  getActivePremiumAccessByToken,
  listFramesForPremiumAccess,
} from "@/lib/premium/queries";
import { getPremiumAccessToken } from "@/lib/premium/session";
import { listActiveStickers } from "@/lib/stickers/queries";
import { listActivePoseReferences } from "@/lib/pose-references/queries";
import { listActiveBackgrounds } from "@/lib/backgrounds/queries";

export const metadata: Metadata = {
  title: "Photo Strip Booth",
};

/**
 * Guard booth membaca `searchParams` + query transaksi (per-request) dan bisa
 * melakukan redirect, jadi halaman ini memang memblokir (bukan shell statis).
 */
export const instant = false;

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function BoothPage({ searchParams }: PageProps<"/booth">) {
  const params = await searchParams;
  const frameIdParam = firstValue(params.frame_id);
  const orderIdParam = firstValue(params.order_id);
  const frameId = frameIdParam ? Number(frameIdParam) : Number.NaN;

  if (!frameIdParam || !Number.isInteger(frameId) || frameId <= 0) {
    redirect("/");
  }

  const frame = await getFrameById(frameId);
  if (!frame) {
    notFound();
  }

  const isFree = frame.access_type === "free";
  let accessExpiresAt: string | null = null;
  let premiumFrames: Awaited<ReturnType<typeof listFramesForPremiumAccess>> = [];
  let accessiblePremiumIds = new Set<number>();

  if (!isFree) {
    const token = await getPremiumAccessToken();
    const access = token ? await getActivePremiumAccessByToken(token) : null;
    premiumFrames = access ? await listFramesForPremiumAccess(access.id) : [];

    const hasPackAccess = premiumFrames.some((item) => item.id === frameId);
    const hasLegacyAccess =
      !hasPackAccess && orderIdParam
        ? Boolean(await getApprovedTransaction(orderIdParam, frameId))
        : false;

    if (!hasPackAccess && !hasLegacyAccess) {
      redirect("/premium");
    }

    accessiblePremiumIds = new Set(premiumFrames.map((item) => item.id));
    if (hasLegacyAccess) accessiblePremiumIds.add(frameId);
    accessExpiresAt =
      hasPackAccess && !hasLegacyAccess ? (access?.expires_at ?? null) : null;
  }

  const [
    freeFrames,
    allPremiumFrames,
    activeStickers,
    poseReferences,
    backgrounds,
  ] = await Promise.all([
    listCatalogFrames({}),
    listPremiumFrames(),
    listActiveStickers().catch(() => []),
    listActivePoseReferences().catch(() => []),
    listActiveBackgrounds().catch(() => []),
  ]);

  const frameOptions = new Map<number, BoothFrameOption>();

  for (const item of freeFrames) {
    frameOptions.set(item.id, {
      id: item.id,
      name: item.name,
      imageUrl: item.image_path ? getFramePublicUrl(item.image_path) : null,
      width: item.width || FRAME_STANDARD_SIZE.width,
      height: item.height || FRAME_STANDARD_SIZE.height,
      slots: item.slots,
      isFree: true,
      categoryName: item.category_name,
      isAccessible: true,
    });
  }

  for (const item of allPremiumFrames) {
    frameOptions.set(item.id, {
      id: item.id,
      name: item.name,
      imageUrl: item.image_path ? getFramePublicUrl(item.image_path) : null,
      width: item.width || FRAME_STANDARD_SIZE.width,
      height: item.height || FRAME_STANDARD_SIZE.height,
      slots: item.slots,
      isFree: false,
      categoryName: null,
      isAccessible: accessiblePremiumIds.has(item.id),
    });
  }

  if (!frameOptions.has(frame.id)) {
    frameOptions.set(frame.id, {
      id: frame.id,
      name: frame.name,
      imageUrl: frame.image_path ? getFramePublicUrl(frame.image_path) : null,
      width: frame.width || FRAME_STANDARD_SIZE.width,
      height: frame.height || FRAME_STANDARD_SIZE.height,
      slots: frame.slots,
      isFree,
      categoryName: null,
      isAccessible: isFree || accessiblePremiumIds.has(frame.id),
    });
  }

  const boothFrame = frameOptions.get(frame.id);
  if (!boothFrame) {
    notFound();
  }

  return (
    <BoothClient
      frame={boothFrame}
      frames={[...frameOptions.values()]}
      stickers={activeStickers}
      poseReferences={poseReferences}
      backgrounds={backgrounds}
      orderId={isFree ? null : (orderIdParam ?? null)}
      accessExpiresAt={accessExpiresAt}
    />
  );
}
