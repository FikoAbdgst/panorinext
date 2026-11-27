import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { GeneralSettingsPanel } from "@/components/admin/settings/general-settings-panel";
import { loadGeneralSettings } from "@/lib/settings/queries";

type PageSearchParams = Promise<
  Record<string, string | string[] | undefined>
>;

export default async function AdminSettingsPage(props: {
  searchParams: PageSearchParams;
}) {
  const params = await props.searchParams;
  const saved = typeof params.saved === "string" ? params.saved : null;
  const error = typeof params.error === "string" ? params.error : null;
  const settings = await loadGeneralSettings();

  return (
    <>
      <AdminPageHeader
        title="Pengaturan umum"
        description="Pengaturan yang dipakai lintas fitur: gambar QRIS, nomor e-wallet, dan nama pemiliknya."
      />

      {saved ? (
        <p
          role="status"
          className="mb-4 rounded-lg border border-green-300 bg-green-50 px-4 py-2 text-sm text-green-800"
        >
          {saved}
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700"
        >
          {error}
        </p>
      ) : null}

      <GeneralSettingsPanel settings={settings} />
    </>
  );
}
