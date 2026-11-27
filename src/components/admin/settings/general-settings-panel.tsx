import Link from "next/link";

import { ImageUploadField } from "@/components/admin/ImageUploadField";
import { STORAGE_BUCKETS } from "@/lib/constants";
import type { GeneralSettings } from "@/lib/settings/queries";

import {
  createGeneralImageUploadUrlAction,
  updateGeneralSettingsAction,
} from "@/app/admin/(panel)/settings/actions";

const PRIMARY_BTN =
  "inline-flex items-center justify-center rounded-lg bg-[#BF3131] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#a52929]";

export function GeneralSettingsPanel({
  settings,
}: {
  settings: GeneralSettings;
}) {
  return (
    <form
      action={updateGeneralSettingsAction}
      className="admin-card space-y-5 p-4 sm:p-5"
    >
      <div>
        <h2 className="text-sm font-bold text-[#2A0A0A]">Pembayaran</h2>
        <p className="mt-0.5 text-xs text-[#7A5A50]">
          Data pembayaran di sini dipakai di seluruh alur, termasuk Cetak &amp;
          Kirim: gambar QRIS serta nomor dan nama pemilik e-wallet.
        </p>
      </div>

      <ImageUploadField
        name="qris_image_path"
        label="Gambar QRIS"
        hint="PNG, JPG, atau WebP maks. 5 MB. Kalau dikosongkan, situs memakai gambar bawaan /qris.jpg."
        bucket={STORAGE_BUCKETS.general}
        initialPath={settings.qrisImagePath}
        initialUrl={settings.qrisImagePath ? settings.qrisImageUrl : null}
        requestUpload={createGeneralImageUploadUrlAction}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-[#4A2A22]">
            Nomor e-wallet / DANA
          </span>
          <input
            name="ewallet_number"
            required
            maxLength={40}
            placeholder="0882 0013 30851"
            defaultValue={settings.ewalletNumber}
            className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-[#BF3131] focus:outline-none focus:ring-2 focus:ring-[#BF3131]/15"
          />
          <span className="text-[11px] text-neutral-500">
            Tampil di instruksi pembayaran customer.
          </span>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-[#4A2A22]">
            Nama pemilik e-wallet
          </span>
          <input
            name="ewallet_name"
            required
            maxLength={80}
            placeholder="PanoriCam"
            defaultValue={settings.ewalletName}
            className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-[#BF3131] focus:outline-none focus:ring-2 focus:ring-[#BF3131]/15"
          />
          <span className="text-[11px] text-neutral-500">
            Nama yang terdaftar di aplikasi e-wallet.
          </span>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={PRIMARY_BTN}>
          Simpan pengaturan
        </button>
        <Link
          href="/admin/print"
          className="text-xs font-semibold text-[#7A3E32] underline hover:text-[#2A0A0A]"
        >
          Kembali ke Cetak &amp; Kirim
        </Link>
      </div>
    </form>
  );
}
