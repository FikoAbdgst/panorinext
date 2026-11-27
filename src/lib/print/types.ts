/** Tipe bersama untuk alur Cetak & Kirim (client + server). */

import type {
  PrintFulfillment,
  PrintOrderStatus,
  PrintPaymentMethod,
} from "@/lib/supabase/database.types";

export type PrintProduct = {
  id: number;
  name: string;
  description: string | null;
  /** Path foto contoh di bucket `print-products`. */
  imagePath: string | null;
  /** URL publik foto contoh (null bila belum ada). */
  imageUrl: string | null;
  price: number;
  minQty: number;
  maxQty: number;
  isActive: boolean;
  sortOrder: number;
};

export type PrintZone = {
  id: number;
  label: string;
  minKm: number;
  maxKm: number;
  price: number;
  isActive: boolean;
  sortOrder: number;
};

export type PrintSettings = {
  studioName: string;
  studioAddress: string;
  studioLat: number;
  studioLng: number;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  maxDeliveryKm: number;
  quoteTtlMinutes: number;
  addressPolicy: string;
  adminWhatsapp: string | null;
  ewalletNumber: string;
  ewalletName: string;
  qrisImageUrl: string;
};

export type PrintConfig = {
  ready: boolean;
  products: PrintProduct[];
  zones: PrintZone[];
  settings: PrintSettings;
};

export type PrintQuote = {
  token: string;
  expiresAt: string;
  productId: number;
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  fulfillment: PrintFulfillment;
  distanceKm: number | null;
  zoneId: number | null;
  zoneLabel: string | null;
  shippingCost: number;
  totalAmount: number;
};

export type PrintOrderSummary = {
  orderId: string;
  status: PrintOrderStatus;
  customerName: string;
  fulfillment: PrintFulfillment;
  totalAmount: number;
  paymentMethod: PrintPaymentMethod;
  createdAt: string;
};

export type PrintAddressIssue = {
  field: "name" | "whatsapp" | "address" | "pin";
  level: "error" | "warning";
  message: string;
};

export function formatRupiah(value: number): string {
  return `Rp ${new Intl.NumberFormat("id-ID").format(Math.round(value))}`;
}

export function formatDistanceKm(value: number | null): string {
  if (value === null) return "—";
  return `${new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: value < 10 ? 1 : 0,
    maximumFractionDigits: 1,
  }).format(value)} km`;
}
