import Link from "next/link";

import { ImageUploadField } from "@/components/admin/ImageUploadField";
import { StudioLocationPicker } from "@/components/admin/print/studio-location-picker";
import { STORAGE_BUCKETS } from "@/lib/constants";

import type { AdminPrintOrder, PrintOrderCounts } from "@/lib/print/queries";
import type { PrintProduct, PrintSettings, PrintZone } from "@/lib/print/types";
import type { PrintOrderStatus } from "@/lib/supabase/database.types";
import { formatDistanceKm, formatRupiah } from "@/lib/print/types";

import {
  createPrintProductAction,
  createPrintProductImageUploadUrlAction,
  createPrintZoneAction,
  deletePrintProductAction,
  deletePrintZoneAction,
  updatePrintOrderAction,
  updatePrintProductAction,
  updatePrintSettingsAction,
  updatePrintZoneAction,
} from "@/app/admin/(panel)/print/actions";

const INPUT_CLASS =
  "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-[#BF3131] focus:outline-none focus:ring-2 focus:ring-[#BF3131]/15";

const PRIMARY_BTN =
  "inline-flex items-center justify-center rounded-lg bg-[#BF3131] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#a52929]";

const SECONDARY_BTN =
  "inline-flex items-center justify-center rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-700 transition hover:bg-neutral-50";

const DANGER_BTN =
  "inline-flex items-center justify-center rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-700 transition hover:bg-red-50";

const STATUS_LABEL: Record<PrintOrderStatus, string> = {
  pending: "Menunggu bayar",
  confirmed: "Dikonfirmasi",
  processing: "Dicetak",
  shipped: "Dikirim",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

const STATUS_CLASS: Record<PrintOrderStatus, string> = {
  pending: "bg-amber-100 text-amber-800",
  confirmed: "bg-sky-100 text-sky-800",
  processing: "bg-indigo-100 text-indigo-800",
  shipped: "bg-violet-100 text-violet-800",
  completed: "bg-green-100 text-green-800",
  cancelled: "bg-red-100 text-red-700",
};

const PAYMENT_LABEL: Record<string, string> = {
  bank_transfer: "Transfer / E-Wallet",
  qris: "QRIS",
};

const ORDER_FILTERS: { value: PrintOrderStatus | "all"; label: string }[] = [
  { value: "all", label: "Semua" },
  { value: "pending", label: "Menunggu" },
  { value: "confirmed", label: "Dikonfirmasi" },
  { value: "processing", label: "Dicetak" },
  { value: "shipped", label: "Dikirim" },
  { value: "completed", label: "Selesai" },
  { value: "cancelled", label: "Dibatalkan" },
];

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium text-neutral-700">{label}</span>
      {children}
      {hint ? <span className="text-[11px] text-neutral-500">{hint}</span> : null}
    </label>
  );
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

export function PrintOrdersPanel({
  orders,
  counts,
  activeStatus,
}: {
  orders: AdminPrintOrder[];
  counts: PrintOrderCounts;
  activeStatus: PrintOrderStatus | "all";
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {ORDER_FILTERS.map((filter) => {
          const isActive = filter.value === activeStatus;
          return (
            <Link
              key={filter.value}
              href={{
                pathname: "/admin/print",
                query:
                  filter.value === "all"
                    ? { tab: "orders" }
                    : { tab: "orders", status: filter.value },
              }}
              className={`rounded-lg border px-3 py-1.5 text-sm transition ${
                isActive
                  ? "border-[#BF3131] bg-[#BF3131] text-white"
                  : "border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50"
              }`}
            >
              {filter.label} ({counts[filter.value]})
            </Link>
          );
        })}
      </div>

      {orders.length === 0 ? (
        <div className="admin-empty">Belum ada pesanan cetak di filter ini.</div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => (
            <article key={order.id} className="admin-card p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-sm font-bold text-[#2A0A0A]">
                    {order.orderId}
                  </p>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    {formatDate(order.createdAt)}
                  </p>
                </div>
                <span
                  className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${STATUS_CLASS[order.status]}`}
                >
                  {STATUS_LABEL[order.status]}
                </span>
              </div>

              <div className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-500">
                    Penerima
                  </p>
                  <p className="font-medium text-neutral-900">{order.customerName}</p>
                  <a
                    href={`https://wa.me/${order.whatsappNumber}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-[#BF3131] hover:underline"
                  >
                    {order.whatsappNumber}
                  </a>
                </div>

                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-500">
                    Penerimaan
                  </p>
                  <p className="font-medium text-neutral-900">
                    {order.fulfillment === "pickup" ? "Ambil di studio" : "Antar"}
                  </p>
                  {order.distanceKm !== null ? (
                    <p className="text-xs text-neutral-500">
                      {formatDistanceKm(order.distanceKm)} ·{" "}
                      {order.zoneLabel ?? "manual"} ·{" "}
                      {order.shippingCost === 0
                        ? "gratis"
                        : formatRupiah(order.shippingCost)}
                    </p>
                  ) : null}
                </div>

                {order.address ? (
                  <div className="sm:col-span-2">
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-500">
                      Alamat
                    </p>
                    <p className="whitespace-pre-line text-sm text-neutral-800">
                      {order.address}
                    </p>
                    {order.addressNote ? (
                      <p className="mt-0.5 text-xs text-neutral-500">
                        Patokan: {order.addressNote}
                      </p>
                    ) : null}
                    {order.latitude !== null && order.longitude !== null ? (
                      <a
                        href={`https://www.openstreetmap.org/?mlat=${order.latitude}&mlon=${order.longitude}#map=17/${order.latitude}/${order.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-block text-xs text-[#BF3131] hover:underline"
                      >
                        Buka titik peta →
                      </a>
                    ) : null}
                  </div>
                ) : null}

                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-500">
                    Pesanan
                  </p>
                  <p className="text-sm text-neutral-900">
                    {order.quantity} × {order.productName}
                  </p>
                  <p className="text-xs text-neutral-500">
                    {PayLabel(order.paymentMethod)} · cetak{" "}
                    {formatRupiah(order.subtotal)}
                  </p>
                </div>

                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-500">
                    Total
                  </p>
                  <p className="text-lg font-bold tabular-nums text-[#2A0A0A]">
                    {formatRupiah(order.totalAmount)}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {order.photoUrl ? (
                  <a
                    href={order.photoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={SECONDARY_BTN}
                  >
                    Lihat foto strip
                  </a>
                ) : null}
                {order.paymentProofUrl ? (
                  <a
                    href={order.paymentProofUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={SECONDARY_BTN}
                  >
                    Lihat bukti bayar
                  </a>
                ) : null}
              </div>

              <details className="mt-3 border-t border-neutral-200 pt-3">
                <summary className="cursor-pointer text-sm font-semibold text-[#BF3131]">
                  Kelola pesanan
                </summary>
                <form
                  action={updatePrintOrderAction}
                  className="mt-3 grid gap-3 sm:grid-cols-2"
                >
                  <input type="hidden" name="id" value={order.id} />
                  <Field label="Status">
                    <select
                      name="status"
                      defaultValue={order.status}
                      className={INPUT_CLASS}
                    >
                      {Object.entries(STATUS_LABEL).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Nomor resi / kurir" hint="Opsional.">
                    <input
                      type="text"
                      name="tracking_number"
                      defaultValue={order.trackingNumber ?? ""}
                      maxLength={120}
                      placeholder="Contoh: GoSend 123456"
                      className={INPUT_CLASS}
                    />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="Catatan admin" hint="Terlihat oleh admin saja.">
                      <textarea
                        name="admin_note"
                        defaultValue={order.adminNote ?? ""}
                        rows={2}
                        maxLength={1000}
                        className={INPUT_CLASS}
                      />
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <button type="submit" className={PRIMARY_BTN}>
                      Simpan perubahan
                    </button>
                  </div>
                </form>
              </details>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function PayLabel(method: string): string {
  return PAYMENT_LABEL[method] ?? method;
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

export function PrintProductsPanel({ products }: { products: PrintProduct[] }) {
  return (
    <div className="space-y-4">
      <details className="admin-card p-4">
        <summary className="cursor-pointer text-sm font-bold text-[#BF3131]">
          + Tambah produk cetak
        </summary>
        <form action={createPrintProductAction} className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Nama produk">
            <input
              name="name"
              required
              maxLength={120}
              placeholder="Photostrip 2×6"
              className={INPUT_CLASS}
            />
          </Field>
          <Field label="Harga per lembar (Rp)">
            <input
              name="price"
              type="number"
              min={0}
              step={500}
              required
              placeholder="Isi harga per lembar"
              className={INPUT_CLASS}
            />
          </Field>
          <Field label="Jumlah minimum">
            <input
              name="min_qty"
              type="number"
              min={1}
              max={20}
              required
              defaultValue={1}
              className={INPUT_CLASS}
            />
          </Field>
          <Field label="Jumlah maksimum">
            <input
              name="max_qty"
              type="number"
              min={1}
              max={20}
              required
              defaultValue={5}
              className={INPUT_CLASS}
            />
          </Field>
          <Field label="Urutan" hint="Hanya urutan tampil (angka kecil lebih dulu), bukan dasar perhitungan tarif.">
            <input
              name="sort_order"
              type="number"
              min={0}
              defaultValue={1}
              className={INPUT_CLASS}
            />
          </Field>
          <div className="flex items-end">
            <label className="flex items-center gap-2 text-sm text-neutral-700">
              <input
                type="checkbox"
                name="is_active"
                defaultChecked
                className="h-4 w-4 accent-[#BF3131]"
              />
              Aktif
            </label>
          </div>
          <div className="sm:col-span-2">
            <ImageUploadField
              name="image_path"
              label="Foto contoh produk"
              hint="Opsional. Tampil sebagai contoh di modal Cetak & Kirim."
              bucket={STORAGE_BUCKETS.productImages}
              requestUpload={createPrintProductImageUploadUrlAction}
            />
          </div>
          <div className="sm:col-span-2">
            <Field label="Deskripsi" hint="Opsional, tampil di modal customer.">
              <input
                name="description"
                maxLength={300}
                placeholder="Cetak hasil booth ukuran 2×6 inci."
                className={INPUT_CLASS}
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <button type="submit" className={PRIMARY_BTN}>
              Simpan produk
            </button>
          </div>
        </form>
      </details>

      {products.length === 0 ? (
        <div className="admin-empty">Belum ada produk cetak.</div>
      ) : (
        <div className="space-y-3">
          {products.map((product) => (
            <article key={product.id} className="admin-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  {product.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={product.imageUrl}
                      alt=""
                      className="h-12 w-12 shrink-0 rounded-lg border border-neutral-200 object-cover"
                    />
                  ) : null}
                  <div>
                    <p className="font-semibold text-neutral-900">
                      {product.name}{" "}
                      <span className="text-xs font-normal text-neutral-500">
                        · urutan {product.sortOrder}
                      </span>
                    </p>
                    <p className="text-sm text-neutral-600">
                      {formatRupiah(product.price)} / lembar · qty{" "}
                      {product.minQty}–{product.maxQty}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-neutral-500">
                  {product.description ?? ""}
                </span>
              </div>

              <details className="mt-3 border-t border-neutral-200 pt-3">
                <summary className="cursor-pointer text-sm font-semibold text-[#BF3131]">
                  Edit produk
                </summary>
                <form
                  action={updatePrintProductAction}
                  className="mt-3 grid gap-3 sm:grid-cols-2"
                >
                  <input type="hidden" name="id" value={product.id} />
                  <Field label="Nama produk">
                    <input
                      name="name"
                      required
                      maxLength={120}
                      defaultValue={product.name}
                      className={INPUT_CLASS}
                    />
                  </Field>
                  <Field label="Harga per lembar (Rp)">
                    <input
                      name="price"
                      type="number"
                      min={0}
                      step={500}
                      required
                      defaultValue={product.price}
                      className={INPUT_CLASS}
                    />
                  </Field>
                  <Field label="Jumlah minimum">
                    <input
                      name="min_qty"
                      type="number"
                      min={1}
                      max={20}
                      required
                      defaultValue={product.minQty}
                      className={INPUT_CLASS}
                    />
                  </Field>
                  <Field label="Jumlah maksimum">
                    <input
                      name="max_qty"
                      type="number"
                      min={1}
                      max={20}
                      required
                      defaultValue={product.maxQty}
                      className={INPUT_CLASS}
                    />
                  </Field>
                  <Field label="Urutan" hint="Hanya urutan tampil (angka kecil lebih dulu), bukan dasar perhitungan tarif.">
                    <input
                      name="sort_order"
                      type="number"
                      min={0}
                      defaultValue={product.sortOrder}
                      className={INPUT_CLASS}
                    />
                  </Field>
                  <div className="flex items-end">
                    <label className="flex items-center gap-2 text-sm text-neutral-700">
                      <input
                        type="checkbox"
                        name="is_active"
                        defaultChecked={product.isActive}
                        className="h-4 w-4 accent-[#BF3131]"
                      />
                      Aktif
                    </label>
                  </div>
                  <div className="sm:col-span-2">
                    <ImageUploadField
                      name="image_path"
                      label="Foto contoh produk"
                      hint="Kosongkan gambar untuk menghapus foto contoh."
                      bucket={STORAGE_BUCKETS.productImages}
                      initialPath={product.imagePath}
                      initialUrl={product.imageUrl}
                      requestUpload={createPrintProductImageUploadUrlAction}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Field label="Deskripsi">
                      <input
                        name="description"
                        maxLength={300}
                        defaultValue={product.description ?? ""}
                        className={INPUT_CLASS}
                      />
                    </Field>
                  </div>
                  <div className="flex flex-wrap gap-2 sm:col-span-2">
                    <button type="submit" className={PRIMARY_BTN}>
                      Simpan perubahan
                    </button>
                  </div>
                </form>
                <form action={deletePrintProductAction} className="mt-2">
                  <input type="hidden" name="id" value={product.id} />
                  <button type="submit" className={DANGER_BTN}>
                    Hapus produk
                  </button>
                </form>
              </details>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Zones
// ---------------------------------------------------------------------------

export function PrintZonesPanel({ zones }: { zones: PrintZone[] }) {
  const maxZoneKm = zones
    .filter((zone) => zone.isActive)
    .reduce((max, zone) => Math.max(max, zone.maxKm), 0);

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-xs leading-relaxed text-sky-900">
        Tarif dipilih dari rentang jarak. Pastikan zona tidak tumpang tindih.
        Contoh: 0–3 km, 3–6 km, 6–10 km. Radius antar maksimum otomatis
        mengikuti batas atas zona aktif tertinggi
        {maxZoneKm > 0 ? ` (sekarang ${maxZoneKm} km)` : ""} — alamat di atas
        radius itu ditolak dan diarahkan ke admin.
      </div>

      <details className="admin-card p-4">
        <summary className="cursor-pointer text-sm font-bold text-[#BF3131]">
          + Tambah zona ongkir
        </summary>
        <form action={createPrintZoneAction} className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Label zona">
            <input
              name="label"
              required
              maxLength={80}
              placeholder="0–3 km"
              className={INPUT_CLASS}
            />
          </Field>
          <Field label="Ongkir (Rp)">
            <input
              name="price"
              type="number"
              min={0}
              step={500}
              required
              placeholder="Isi tarif ongkir"
              className={INPUT_CLASS}
            />
          </Field>
          <Field label="Jarak minimum (km)">
            <input
              name="min_km"
              type="number"
              min={0}
              step="0.01"
              required
              defaultValue={0}
              className={INPUT_CLASS}
            />
          </Field>
          <Field label="Jarak maksimum (km)">
            <input
              name="max_km"
              type="number"
              min={0.01}
              step="0.01"
              required
              defaultValue={3}
              className={INPUT_CLASS}
            />
          </Field>
          <Field label="Urutan" hint="Hanya urutan tampil (angka kecil lebih dulu), bukan dasar perhitungan tarif.">
            <input
              name="sort_order"
              type="number"
              min={0}
              defaultValue={1}
              className={INPUT_CLASS}
            />
          </Field>
          <div className="flex items-end">
            <label className="flex items-center gap-2 text-sm text-neutral-700">
              <input
                type="checkbox"
                name="is_active"
                defaultChecked
                className="h-4 w-4 accent-[#BF3131]"
              />
              Aktif
            </label>
          </div>
          <div className="sm:col-span-2">
            <button type="submit" className={PRIMARY_BTN}>
              Simpan zona
            </button>
          </div>
        </form>
      </details>

      {zones.length === 0 ? (
        <div className="admin-empty">Belum ada zona ongkir.</div>
      ) : (
        <div className="space-y-3">
          {zones.map((zone) => (
            <article key={zone.id} className="admin-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-neutral-900">{zone.label}</p>
                  <p className="text-sm text-neutral-600">
                    {zone.minKm}–{zone.maxKm} km · {formatRupiah(zone.price)}
                  </p>
                </div>
                <span className="text-xs text-neutral-500">
                  urutan {zone.sortOrder}
                </span>
              </div>

              <details className="mt-3 border-t border-neutral-200 pt-3">
                <summary className="cursor-pointer text-sm font-semibold text-[#BF3131]">
                  Edit zona
                </summary>
                <form
                  action={updatePrintZoneAction}
                  className="mt-3 grid gap-3 sm:grid-cols-2"
                >
                  <input type="hidden" name="id" value={zone.id} />
                  <Field label="Label zona">
                    <input
                      name="label"
                      required
                      maxLength={80}
                      defaultValue={zone.label}
                      className={INPUT_CLASS}
                    />
                  </Field>
                  <Field label="Ongkir (Rp)">
                    <input
                      name="price"
                      type="number"
                      min={0}
                      step={500}
                      required
                      defaultValue={zone.price}
                      className={INPUT_CLASS}
                    />
                  </Field>
                  <Field label="Jarak minimum (km)">
                    <input
                      name="min_km"
                      type="number"
                      min={0}
                      step="0.01"
                      required
                      defaultValue={zone.minKm}
                      className={INPUT_CLASS}
                    />
                  </Field>
                  <Field label="Jarak maksimum (km)">
                    <input
                      name="max_km"
                      type="number"
                      min={0.01}
                      step="0.01"
                      required
                      defaultValue={zone.maxKm}
                      className={INPUT_CLASS}
                    />
                  </Field>
                  <Field label="Urutan" hint="Hanya urutan tampil (angka kecil lebih dulu), bukan dasar perhitungan tarif.">
                    <input
                      name="sort_order"
                      type="number"
                      min={0}
                      defaultValue={zone.sortOrder}
                      className={INPUT_CLASS}
                    />
                  </Field>
                  <div className="flex items-end">
                    <label className="flex items-center gap-2 text-sm text-neutral-700">
                      <input
                        type="checkbox"
                        name="is_active"
                        defaultChecked={zone.isActive}
                        className="h-4 w-4 accent-[#BF3131]"
                      />
                      Aktif
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2 sm:col-span-2">
                    <button type="submit" className={PRIMARY_BTN}>
                      Simpan perubahan
                    </button>
                  </div>
                </form>
                <form action={deletePrintZoneAction} className="mt-2">
                  <input type="hidden" name="id" value={zone.id} />
                  <button type="submit" className={DANGER_BTN}>
                    Hapus zona
                  </button>
                </form>
              </details>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export function PrintSettingsPanel({ settings }: { settings: PrintSettings }) {
  return (
    <form
      action={updatePrintSettingsAction}
      className="admin-card space-y-5 p-4 sm:p-5"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nama studio">
          <input
            name="studio_name"
            required
            maxLength={120}
            defaultValue={settings.studioName}
            className={INPUT_CLASS}
          />
        </Field>
        <Field label="WhatsApp admin" hint="Opsional, dipakai untuk tautan bantuan.">
          <input
            name="admin_whatsapp"
            defaultValue={settings.adminWhatsapp ?? ""}
            placeholder="0882 0013 30851"
            className={INPUT_CLASS}
          />
        </Field>
        <div className="sm:col-span-2">
          <p className="mb-1.5 text-sm font-medium text-neutral-700">
            Lokasi studio
          </p>
          <StudioLocationPicker
            initialLat={settings.studioLat}
            initialLng={settings.studioLng}
            initialAddress={settings.studioAddress}
          />
        </div>
        <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs leading-relaxed text-sky-900">
          Radius antar maksimum mengikuti batas atas zona ongkir tertinggi
          {settings.maxDeliveryKm > 0
            ? ` (sekarang ${settings.maxDeliveryKm} km)`
            : ""}
          . Atur di tab{" "}
          <Link
            href="/admin/print?tab=zones"
            className="font-semibold underline"
          >
            Zona ongkir
          </Link>
          .
        </div>
        <Field
          label="Masa berlaku harga (menit)"
          hint="Disimpan di database (print_settings.quote_ttl_minutes). 5–1440 menit."
        >
          <input
            name="quote_ttl_minutes"
            type="number"
            min={5}
            max={1440}
            required
            defaultValue={settings.quoteTtlMinutes}
            className={INPUT_CLASS}
          />
        </Field>
        <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs leading-relaxed text-neutral-700 sm:col-span-2">
          Gambar QRIS, nomor e-wallet, dan nama pemilik e-wallet diatur di{" "}
          <Link
            href="/admin/settings"
            className="font-semibold text-[#BF3131] underline"
          >
            Pengaturan umum
          </Link>
          .
        </div>
        <div className="flex items-end gap-4">
          <label className="flex items-center gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              name="pickup_enabled"
              defaultChecked={settings.pickupEnabled}
              className="h-4 w-4 accent-[#BF3131]"
            />
            Aktifkan ambil di studio
          </label>
          <label className="flex items-center gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              name="delivery_enabled"
              defaultChecked={settings.deliveryEnabled}
              className="h-4 w-4 accent-[#BF3131]"
            />
            Aktifkan antar
          </label>
        </div>
      </div>

      <div className="rounded-lg border border-neutral-200 bg-[#FFFBF3] px-4 py-3 text-xs leading-relaxed text-[#6B4A3E]">
        <span className="font-semibold text-[#2A0A0A]">
          Bagaimana masa berlaku harga bekerja:{" "}
        </span>
        saat customer menekan “Hitung”, server menghitung total (produk ×
        jumlah + ongkir zona) lalu mengunci angka itu di dalam token bertanda
        tangan selama {settings.quoteTtlMinutes} menit. Order yang dikirim
        dengan token kedaluwarsa — atau setelah tarif diubah admin — ditolak,
        dan customer diminta menghitung ulang. Jadi angka ini hanya batas usia
        penawaran, bukan lama proses cetak.
      </div>

      <Field
        label="Teks kebijakan alamat"
        hint="Ditampilkan di checkbox konfirmasi customer."
      >
        <textarea
          name="address_policy"
          required
          rows={4}
          maxLength={1000}
          defaultValue={settings.addressPolicy}
          className={INPUT_CLASS}
        />
      </Field>

      <button type="submit" className={PRIMARY_BTN}>
        Simpan pengaturan
      </button>
    </form>
  );
}
