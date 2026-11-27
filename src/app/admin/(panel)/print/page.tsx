import { Suspense } from "react";

import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import {
  PrintOrdersPanel,
  PrintProductsPanel,
  PrintSettingsPanel,
  PrintZonesPanel,
} from "@/components/admin/print/print-admin";
import {
  PRINT_TABS,
  PrintTabs,
  type PrintTabValue,
} from "@/components/admin/print/print-tabs";
import { AdminLoading } from "@/components/admin/ui";
import {
  countPrintOrders,
  listAllPrintProducts,
  listAllPrintZones,
  listPrintOrders,
  loadPrintConfig,
} from "@/lib/print/queries";
import type { PrintOrderStatus } from "@/lib/supabase/database.types";

const ORDER_STATUSES: PrintOrderStatus[] = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "completed",
  "cancelled",
];

type PageSearchParams = Promise<
  Record<string, string | string[] | undefined>
>;

export default function AdminPrintPage(props: {
  searchParams: PageSearchParams;
}) {
  return (
    <>
      <AdminPageHeader
        title="Cetak & Kirim"
        description="Kelola pesanan cetak, harga produk, tarif ongkir per zona, dan pengaturan studio."
      />

      <Suspense fallback={<AdminLoading label="Memuat data cetak..." />}>
        <PrintContent searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function PrintContent({
  searchParams,
}: {
  searchParams: PageSearchParams;
}) {
  const params = await searchParams;
  const rawTab = typeof params.tab === "string" ? params.tab : "orders";
  const tab: PrintTabValue = PRINT_TABS.some((item) => item.value === rawTab)
    ? (rawTab as PrintTabValue)
    : "orders";

  const saved = typeof params.saved === "string" ? params.saved : null;
  const error = typeof params.error === "string" ? params.error : null;

  return (
    <div className="space-y-5">
      <PrintTabs activeTab={tab} />

      {saved ? (
        <p
          role="status"
          className="rounded-lg border border-green-300 bg-green-50 px-4 py-2 text-sm text-green-800"
        >
          {saved}
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700"
        >
          {error}
        </p>
      ) : null}

      {tab === "orders" ? (
        <PrintOrdersTab rawStatus={params.status} />
      ) : null}
      {tab === "products" ? <PrintProductsTab /> : null}
      {tab === "zones" ? <PrintZonesTab /> : null}
      {tab === "settings" ? <PrintSettingsTab /> : null}
    </div>
  );
}

async function PrintOrdersTab({
  rawStatus,
}: {
  rawStatus: unknown;
}) {
  const status: PrintOrderStatus | "all" =
    typeof rawStatus === "string" &&
    ORDER_STATUSES.includes(rawStatus as PrintOrderStatus)
      ? (rawStatus as PrintOrderStatus)
      : "all";

  const [orders, counts] = await Promise.all([
    listPrintOrders(status),
    countPrintOrders(),
  ]);

  return (
    <PrintOrdersPanel orders={orders} counts={counts} activeStatus={status} />
  );
}

async function PrintProductsTab() {
  const products = await listAllPrintProducts();
  return <PrintProductsPanel products={products} />;
}

async function PrintZonesTab() {
  const zones = await listAllPrintZones();
  return <PrintZonesPanel zones={zones} />;
}

async function PrintSettingsTab() {
  const config = await loadPrintConfig();
  return (
    <div className="space-y-4">
      {!config.ready ? (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900">
          Database belum terhubung. Perubahan pengaturan belum bisa disimpan.
        </p>
      ) : null}
      <PrintSettingsPanel settings={config.settings} />
    </div>
  );
}
