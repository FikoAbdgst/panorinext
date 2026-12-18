import { Suspense } from "react";

import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { PoseReferenceAdminList } from "@/components/admin/pose-references/PoseReferenceAdminList";
import { AdminLoading } from "@/components/admin/ui";
import { listPoseReferences } from "@/lib/pose-references/queries";

export default function AdminPoseReferencesPage() {
  return (
    <>
      <AdminPageHeader
        title="Referensi Pose"
        description="Kelola gambar contoh pose atau meme untuk pengguna yang bingung bergaya. Pengguna bisa membukanya secara opsional dari kamera booth dan flipbook."
      />

      <Suspense fallback={<AdminLoading label="Memuat referensi pose..." />}>
        <PoseReferenceList />
      </Suspense>
    </>
  );
}

async function PoseReferenceList() {
  const references = await listPoseReferences();
  return <PoseReferenceAdminList references={references} />;
}
