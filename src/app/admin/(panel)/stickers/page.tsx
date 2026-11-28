import { Suspense } from "react";

import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { StickerAdminList } from "@/components/admin/stickers/StickerAdminList";
import { AdminLoading } from "@/components/admin/ui";
import { listStickers } from "@/lib/stickers/queries";

export default function AdminStickersPage() {
  return (
    <>
      <AdminPageHeader
        title="Sticker"
        description="Kelola komponen dekorasi untuk mengedit hasil foto di booth. Sticker emoji langsung bisa dipakai; sticker gambar mendukung PNG transparan."
      />

      <Suspense fallback={<AdminLoading label="Memuat daftar sticker..." />}>
        <StickerList />
      </Suspense>
    </>
  );
}

async function StickerList() {
  const stickers = await listStickers();
  return <StickerAdminList stickers={stickers} />;
}
