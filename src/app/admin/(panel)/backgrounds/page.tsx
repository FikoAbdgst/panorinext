import { Suspense } from "react";

import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { BackgroundAdminList } from "@/components/admin/backgrounds/BackgroundAdminList";
import { AdminLoading } from "@/components/admin/ui";
import { listBackgrounds } from "@/lib/backgrounds/queries";

export default function AdminBackgroundsPage() {
  return (
    <>
      <AdminPageHeader
        title="Latar Booth"
        description="Kelola gambar latar untuk mengganti latar foto di meja edit photostrip. Unggah foto tirai, studio, atau pemandangan lain yang cocok."
      />

      <Suspense fallback={<AdminLoading label="Memuat daftar latar..." />}>
        <BackgroundList />
      </Suspense>
    </>
  );
}

async function BackgroundList() {
  const backgrounds = await listBackgrounds();
  return <BackgroundAdminList backgrounds={backgrounds} />;
}
