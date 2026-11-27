import type { PrintAddressIssue } from "./types";

const POSTAL_CODE_PATTERN = /\b[0-9]{5}\b/;
const WHATSAPP_PATTERN = /^(?:62|0)8[1-9][0-9]{6,11}$/;

export function normalizeWhatsapp(value: string): string {
  const digits = value.replace(/[^0-9]/g, "");
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  return digits;
}

export function isValidWhatsapp(value: string): boolean {
  return WHATSAPP_PATTERN.test(normalizeWhatsapp(value));
}

export type AddressInput = {
  name: string;
  whatsapp: string;
  address: string;
  addressNote: string;
  latitude: number | null;
  longitude: number | null;
};

export type AddressValidationOptions = {
  /** Untuk pickup, alamat & pin tidak diperlukan. */
  delivery?: boolean;
};

export type AddressValidation = {
  ok: boolean;
  issues: PrintAddressIssue[];
  errors: PrintAddressIssue[];
  warnings: PrintAddressIssue[];
};

/**
 * Validasi yang membantu, bukan menghakimi. Error memblokir submit; warning
 * tetap boleh lanjut setelah customer mencentang konfirmasi alamat.
 */
export function validateAddress(
  input: AddressInput,
  options: AddressValidationOptions = {},
): AddressValidation {
  const delivery = options.delivery ?? true;
  const issues: PrintAddressIssue[] = [];
  const name = input.name.trim();
  const address = input.address.trim();
  const note = input.addressNote.trim();

  if (name.length < 2) {
    issues.push({
      field: "name",
      level: "error",
      message: "Nama penerima minimal 2 karakter.",
    });
  }

  if (!input.whatsapp.trim()) {
    issues.push({
      field: "whatsapp",
      level: "error",
      message: "Nomor WhatsApp wajib diisi.",
    });
  } else if (!isValidWhatsapp(input.whatsapp)) {
    issues.push({
      field: "whatsapp",
      level: "error",
      message: "Format WhatsApp belum benar. Contoh: 0812 3456 7890.",
    });
  }

  if (!delivery) {
    const errors = issues.filter((issue) => issue.level === "error");
    const warnings = issues.filter((issue) => issue.level === "warning");
    return { ok: errors.length === 0, issues, errors, warnings };
  }

  if (!address) {
    issues.push({
      field: "address",
      level: "error",
      message: "Alamat belum terisi. Tandai titik alamat di peta dulu.",
    });
  } else if (address.length < 15) {
    issues.push({
      field: "address",
      level: "error",
      message:
        "Alamat terlalu singkat. Geser pin sedikit agar alamat lebih lengkap.",
    });
  } else if (address.length > 500) {
    issues.push({
      field: "address",
      level: "error",
      message: "Alamat maksimal 500 karakter.",
    });
  } else if (!POSTAL_CODE_PATTERN.test(address)) {
    issues.push({
      field: "address",
      level: "warning",
      message: "Kode pos 5 digit belum terlihat di alamat.",
    });
  }

  if (input.latitude === null || input.longitude === null) {
    issues.push({
      field: "pin",
      level: "error",
      message: "Tandai titik alamat di peta supaya ongkir bisa dihitung.",
    });
  }

  if (note.length > 200) {
    issues.push({
      field: "address",
      level: "error",
      message: "Patokan maksimal 200 karakter.",
    });
  }

  const errors = issues.filter((issue) => issue.level === "error");
  const warnings = issues.filter((issue) => issue.level === "warning");
  return { ok: errors.length === 0, issues, errors, warnings };
}
