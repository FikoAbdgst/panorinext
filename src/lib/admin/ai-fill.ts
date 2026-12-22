import { generateFrameDescription } from "./auto-text";

/**
 * Utilitas "Isi otomatis dengan AI" untuk form CRUD admin.
 *
 * File ini aman dipakai di client maupun server (tanpa `server-only`):
 * route `/api/admin/ai-fill` memakai generator lokal di sini sebagai fallback
 * ketika provider AI belum dikonfigurasi atau sedang gagal dihubungi.
 */

export const AI_FILL_RESOURCES = [
  "frame",
  "flipbook-frame",
  "pose-reference",
  "sticker",
  "background",
  "pack",
  "category",
] as const;

export type AiFillResource = (typeof AI_FILL_RESOURCES)[number];

export const AI_FILL_FIELDS = [
  "name",
  "slug",
  "description",
  "title",
  "category",
] as const;

export type AiFillField = (typeof AI_FILL_FIELDS)[number];

export const AI_FILL_ALLOWED_FIELDS: Record<
  AiFillResource,
  readonly AiFillField[]
> = {
  frame: ["name", "slug", "description"],
  "flipbook-frame": ["name", "slug"],
  "pose-reference": ["title", "category"],
  sticker: ["name"],
  background: ["name"],
  pack: ["name", "slug", "description"],
  category: ["name"],
};

export const AI_FILL_LIMITS: Record<
  AiFillResource,
  Partial<Record<AiFillField, number>>
> = {
  frame: { name: 120, slug: 80, description: 400 },
  "flipbook-frame": { name: 80, slug: 80 },
  "pose-reference": { title: 80, category: 40 },
  sticker: { name: 80 },
  background: { name: 80 },
  pack: { name: 120, slug: 80, description: 500 },
  category: { name: 120 },
};

export type AiFillContextValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | string[];

export type AiFillContext = Record<string, AiFillContextValue>;

export type AiFillRequest = {
  resource: AiFillResource;
  fields: AiFillField[];
  context?: AiFillContext;
  imageName?: string | null;
  imageDataUrl?: string | null;
  /** Path gambar yang sudah tersimpan di storage (mode edit). */
  imagePath?: string | null;
  variant?: number;
};

export type AiFillResult = {
  fields: Record<string, string>;
  source: "ai" | "local";
  provider?: string;
  note?: string;
};

const MAX_IMAGE_DATA_URL_LENGTH = 1_500_000;
const IMAGE_DATA_URL_PATTERN =
  /^data:image\/(?:png|jpeg|jpg|webp);base64,[a-z0-9+/=\s]+$/i;

export function isAiFillResource(value: unknown): value is AiFillResource {
  return (
    typeof value === "string" &&
    (AI_FILL_RESOURCES as readonly string[]).includes(value)
  );
}

export function isAiFillField(value: unknown): value is AiFillField {
  return (
    typeof value === "string" &&
    (AI_FILL_FIELDS as readonly string[]).includes(value)
  );
}

function sanitizeContextValue(value: unknown): AiFillContextValue {
  if (typeof value === "string") {
    return value.replace(/\s+/g, " ").trim().slice(0, 600);
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : undefined;
  }
  if (typeof value === "boolean" || value === null) {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.replace(/\s+/g, " ").trim().slice(0, 100))
      .filter(Boolean)
      .slice(0, 20);
  }
  return undefined;
}

function sanitizeImageDataUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > MAX_IMAGE_DATA_URL_LENGTH ||
    !IMAGE_DATA_URL_PATTERN.test(trimmed)
  ) {
    return null;
  }
  return trimmed;
}

function sanitizeImagePath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > 200 ||
    trimmed.includes("..") ||
    !/^[A-Za-z0-9][A-Za-z0-9._/-]*\.(?:png|jpe?g|webp)$/i.test(trimmed)
  ) {
    return null;
  }
  return trimmed;
}

/**
 * Validasi payload dari client sebelum dipakai provider AI / generator lokal.
 */
export function sanitizeAiFillRequest(
  raw: unknown,
): { ok: true; request: AiFillRequest } | { ok: false; error: string } {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, error: "Permintaan tidak valid." };
  }

  const input = raw as Record<string, unknown>;
  if (!isAiFillResource(input.resource)) {
    return { ok: false, error: "Jenis form tidak dikenal." };
  }
  const resource = input.resource;

  const allowed = AI_FILL_ALLOWED_FIELDS[resource];
  const requestedRaw = Array.isArray(input.fields) ? input.fields : [];
  const seen = new Set<AiFillField>();
  const fields: AiFillField[] = [];
  for (const item of requestedRaw) {
    if (!isAiFillField(item) || !allowed.includes(item) || seen.has(item)) {
      continue;
    }
    seen.add(item);
    fields.push(item);
  }
  if (fields.length === 0) {
    return { ok: false, error: "Tidak ada field yang bisa diisi otomatis." };
  }

  const context: AiFillContext = {};
  if (
    typeof input.context === "object" &&
    input.context !== null &&
    !Array.isArray(input.context)
  ) {
    const entries = Object.entries(input.context).slice(0, 24);
    for (const [key, value] of entries) {
      if (!/^[a-zA-Z0-9_]{1,40}$/.test(key)) continue;
      const sanitized = sanitizeContextValue(value);
      if (sanitized !== undefined) {
        context[key] = sanitized;
      }
    }
  }

  const imageName =
    typeof input.imageName === "string"
      ? input.imageName.trim().slice(0, 200) || null
      : null;
  const variantRaw = Number(input.variant ?? 0);
  const variant = Number.isFinite(variantRaw)
    ? Math.min(99, Math.max(0, Math.trunc(variantRaw)))
    : 0;

  return {
    ok: true,
    request: {
      resource,
      fields,
      context,
      imageName,
      imageDataUrl: sanitizeImageDataUrl(input.imageDataUrl),
      imagePath: sanitizeImagePath(input.imagePath),
      variant,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Helper teks                                                                */
/* -------------------------------------------------------------------------- */

function hashText(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

function pickVariant<T>(
  items: readonly T[],
  seed: number,
  variant: number,
): T {
  const safeIndex = Math.abs(seed + variant * 7) % Math.max(1, items.length);
  return items[safeIndex] ?? items[0];
}

export function collapseAiText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function truncateAiText(value: string, maxLength: number): string {
  const collapsed = collapseAiText(value);
  if (collapsed.length <= maxLength) return collapsed;
  if (maxLength <= 1) return collapsed.slice(0, maxLength);
  return `${collapsed.slice(0, maxLength - 1).trimEnd()}…`;
}

export function slugifyAiText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

const SMALL_WORDS = new Set([
  "dan",
  "di",
  "ke",
  "dari",
  "yang",
  "untuk",
  "dengan",
  "atau",
  "the",
  "of",
  "in",
  "on",
  "and",
  "a",
  "an",
]);

function titleCase(value: string): string {
  return value
    .split(" ")
    .filter(Boolean)
    .map((word, index) => {
      if (/^(y2k|3d|4d|id|vip|diy)$/i.test(word)) return word.toUpperCase();
      const lower = word.toLowerCase();
      if (index > 0 && SMALL_WORDS.has(lower)) return lower;
      return `${lower.charAt(0).toUpperCase()}${lower.slice(1)}`;
    })
    .join(" ");
}

/** Rapikan nama yang sudah diketik admin tanpa merusak brand/kapitalisasi campuran. */
function polishName(value: string): string {
  const collapsed = collapseAiText(value);
  if (!collapsed) return "";
  if (collapsed === collapsed.toLowerCase() || collapsed === collapsed.toUpperCase()) {
    return titleCase(collapsed);
  }
  return collapsed;
}

const FILE_LEADING_JUNK = new Set([
  "img",
  "image",
  "photo",
  "foto",
  "file",
  "gambar",
  "upload",
  "screenshot",
  "screen",
  "shot",
  "whatsapp",
  "wa",
  "dsc",
  "pxl",
  "untitled",
  "unnamed",
  "new",
  "edit",
  "final",
  "copy",
  "sticker",
  "stiker",
  "pose",
  "ref",
  "reference",
  "referensi",
  "background",
  "bg",
  "latar",
  "backdrop",
  "frame",
  "overlay",
  "bingkai",
  "template",
]);

const FILE_EXTRA_JUNK = new Set([
  "at",
  "the",
  "and",
  "of",
  "in",
  "on",
  "untitled",
  "unnamed",
  "screenshot",
  "screen",
  "shot",
]);

/** Ubah nama file deskriptif (mis. `sticker-hati-pink.png`) menjadi nama rapi. */
function nameFromFileName(fileName?: string | null): string {
  if (!fileName) return "";
  let stem = fileName.split(/[\\/]/).pop() ?? "";
  stem = stem.replace(/\.[a-z0-9]{2,5}$/i, "");
  try {
    stem = decodeURIComponent(stem);
  } catch {
    // Biarkan nama asli bila bukan URI-encoded.
  }
  stem = stem.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
  if (!stem.trim()) return "";
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(stem)) return "";

  let tokens = stem
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((token) => token.toLowerCase())
    .filter((token) => !/^\d+$/.test(token))
    .filter((token) => !(/^[a-f0-9]{8,}$/i.test(token) && /\d/.test(token)));

  while (tokens.length > 1 && FILE_LEADING_JUNK.has(tokens[0] ?? "")) {
    tokens.shift();
  }
  tokens = tokens.filter(
    (token) => !FILE_LEADING_JUNK.has(token) && !FILE_EXTRA_JUNK.has(token),
  );
  if (tokens.length === 0) return "";

  const candidate = tokens.slice(0, 6).join(" ");
  if (candidate.length < 3) return "";
  return titleCase(candidate);
}

function initialName(
  current: string,
  fileName: string | null | undefined,
  suggestions: readonly string[],
  seedText: string,
  variant: number,
): string {
  const typed = polishName(current);
  if (typed) return typed;
  const fromFile = nameFromFileName(fileName);
  if (fromFile) return fromFile;
  return pickVariant(suggestions, hashText(seedText), variant);
}

function contextText(context: AiFillContext, key: string): string {
  const value = context[key];
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function contextNumber(context: AiFillContext, key: string): number | null {
  const raw = context[key];
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim() !== "") {
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function contextStringList(context: AiFillContext, key: string): string[] {
  const value = context[key];
  if (Array.isArray(value)) {
    return value.map((item) => item.trim()).filter(Boolean).slice(0, 20);
  }
  if (typeof value === "string" && value.trim()) {
    return value
      .split(/\s*(?:,|\||;)\s*/)
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 20);
  }
  return [];
}

/* -------------------------------------------------------------------------- */
/* Saran lokal per jenis CRUD                                                 */
/* -------------------------------------------------------------------------- */

const FRAME_NAMES = [
  "Momen Hangat",
  "Senja Romantis",
  "Ceria Bersama",
  "Kenangan Manis",
  "Bingkai Cerita",
  "Sedikit Nostalgia",
  "Pelangi Ceria",
  "Langkah Baru",
  "Tawa Bahagia",
  "Cahaya Pagi",
  "Pesta Kecil",
  "Selalu Bersama",
] as const;

const FLIPBOOK_NAMES = [
  "Vintage Album",
  "Pastel Memories",
  "Klasik Foto",
  "Senja Cerita",
  "Koleksi Hangat",
  "Buku Kenangan",
  "Momen Manis",
  "Retro Strip",
  "Film Lama",
  "Cerita Kita",
  "Album Ceria",
  "Bingkai Lembut",
  "Putih Bersih",
  "Hitam Elegan",
  "Bunga Tekan",
  "Kertas Kraft",
  "Polaroid Klasik",
  "Mimpi Pastel",
] as const;

const POSE_TITLES = [
  "Tunjuk Kamera",
  "Angkat Tangan",
  "Peace di Depan",
  "Duduk Santai",
  "Bergaya Elegan",
  "Selfie Berdua",
  "Tangan di Pipi",
  "Melihat ke Samping",
  "Melompat Ceria",
  "Pose Hati",
  "Acungkan Jempol",
  "Bersandar Santai",
  "Tertawa Lepas",
  "Tangan di Pinggang",
  "Melambai Ramah",
  "Duduk Bersila",
  "Pose Kaget",
  "Pose Keren",
] as const;

const POSE_CATEGORIES = [
  "Lucu",
  "Elegan",
  "Berdua",
  "Santai",
  "Formal",
  "Kreatif",
  "Romantis",
  "Keluarga",
  "Sahabat",
  "Aesthetic",
] as const;

const POSE_CATEGORY_RULES: Array<{ pattern: RegExp; value: string }> = [
  { pattern: /lucu|fun|gemas|kawaii|ceria|joget|tawa|kaget|jempol/, value: "Lucu" },
  { pattern: /elegan|formal|rapi|anggun|kerja|kantor/, value: "Elegan" },
  { pattern: /berdua|duo|pasangan|selfie|couple|teman|sahabat|keluarga/, value: "Berdua" },
  { pattern: /santai|duduk|bersandar|tidur|rebahan/, value: "Santai" },
  { pattern: /romantis|valentine|sayang|hati|ciuman/, value: "Romantis" },
  { pattern: /kreatif|unik|aneh|seni/, value: "Kreatif" },
];

const STICKER_NAMES = [
  "Hati Pink",
  "Bintang Kilau",
  "Pita Retro",
  "Balon Ceria",
  "Awan Lucu",
  "Bunga Pastel",
  "Kucing Gemas",
  "Anjing Setia",
  "Mahkota Emas",
  "Kacamata Keren",
  "Pelangi Mini",
  "Kilau Sparkle",
  "Pita Merah",
  "Cupcake Manis",
  "Es Krim Ceria",
  "Pesawat Kertas",
  "Bulan Sabit",
  "Matahari Senyum",
  "Daun Tropis",
  "Topi Pesta",
  "Kembang Api",
  "Pita Pastel",
  "Wajah Senyum",
  "Jantung Merah",
  "Bintang Kuning",
  "Awan Mimpi",
  "Kupu-Kupu",
  "Bunga Matahari",
  "Pita Biru",
  "Stiker Lucu",
] as const;

const BACKGROUND_NAMES = [
  "Tirai Merah",
  "Studio Klasik",
  "Taman Bunga",
  "Senja Pantai",
  "Dinding Pastel",
  "Ruang Vintage",
  "Langit Cerah",
  "Kafe Hangat",
  "Latar Krem",
  "Panggung Elegan",
  "Hutan Pinus",
  "Pantai Tropis",
  "Kota Senja",
  "Ruang Minimalis",
  "Bunga Sakura",
  "Lampu Neon",
  "Kamar Aesthetic",
  "Gudang Kayu",
  "Teras Rumah",
  "Taman Hijau",
  "Latar Putih",
  "Latar Hitam",
  "Bokeh Malam",
  "Studio Merah",
] as const;

const PACK_NAMES = [
  "Paket Lengkap",
  "Koleksi Premium",
  "Paket Spesial",
  "Album Eksklusif",
  "Paket Hemat",
  "Koleksi Favorit",
] as const;

const CATEGORY_NAMES = [
  "Aesthetic",
  "Romantis",
  "Lucu",
  "Formal",
  "Keluarga",
  "Vintage",
  "Y2K",
  "Alam",
  "Festival",
  "Wisuda",
  "Bayi",
  "Ulang Tahun",
  "Wisata",
  "Minimalis",
  "Retro",
  "Elegan",
] as const;

function suggestPoseCategory(text: string, variant: number): string {
  const normalized = text.toLowerCase();
  for (const rule of POSE_CATEGORY_RULES) {
    if (rule.pattern.test(normalized)) return rule.value;
  }
  return pickVariant(POSE_CATEGORIES, hashText(normalized || "pose"), variant);
}

function buildPackDescription(
  name: string,
  frameNames: string[],
  count: number,
  durationDays: number | null,
  variant: number,
): string {
  const duration =
    durationDays && durationDays > 0
      ? `${Math.round(durationDays)} hari`
      : "sesuai masa aktif paket";
  const frameCount = frameNames.length > 0 ? frameNames.length : count;
  const listText =
    frameNames.length > 0
      ? ` (${frameNames.slice(0, 3).join(", ")}${
          frameNames.length > 3 ? ", dan lainnya" : ""
        })`
      : "";
  const accessText =
    frameCount > 0
      ? `${frameCount} frame premium${listText}`
      : "semua frame premium pilihan";

  const templates = [
    `${name} membuka ${accessText} dengan satu kode akses. Masa aktif ${duration} sejak kode pertama dipakai, praktis untuk mengabadikan berbagai momen dalam satu paket.`,
    `Dapatkan ${accessText} sekaligus lewat ${name}. Satu kode berlaku untuk seluruh frame pilihan selama ${duration} — hemat dan fleksibel untuk sesi foto bersama teman maupun keluarga.`,
    `${name} menghadirkan koleksi ${accessText} dalam satu paket. Begitu kode diaktifkan, semua frame terbuka selama ${duration}. Cocok untuk kamu yang ingin berganti gaya di setiap jepretan.`,
  ];
  return pickVariant(
    templates,
    hashText(`${name}|${frameNames.join("|")}|${frameCount}`),
    variant,
  );
}

/**
 * Generator lokal deterministik (tanpa API key) untuk seluruh CRUD admin.
 * Hasil tetap bisa divariasikan lewat `variant`.
 */
export function generateAiFillLocal(request: AiFillRequest): AiFillResult {
  const { resource, fields } = request;
  const context = request.context ?? {};
  const variant = request.variant ?? 0;
  const imageName =
    request.imageName ?? (contextText(context, "imageName") || null);

  const result: Record<string, string> = {};
  const assign = (field: AiFillField, value: string) => {
    if (!fields.includes(field)) return;
    const limit = AI_FILL_LIMITS[resource][field] ?? 500;
    const cleaned =
      field === "slug"
        ? slugifyAiText(value)
        : truncateAiText(value, limit);
    if (cleaned) result[field] = cleaned;
  };

  if (resource === "frame") {
    const name = initialName(
      contextText(context, "name"),
      imageName,
      FRAME_NAMES,
      `frame|${contextText(context, "categoryName")}`,
      variant,
    );
    const categoryName = contextText(context, "categoryName") || null;
    const slotCount = contextNumber(context, "slotCount") ?? undefined;
    const accessRaw = contextText(context, "accessType");
    const accessType =
      accessRaw === "premium" || accessRaw === "free" ? accessRaw : undefined;
    const description = generateFrameDescription({
      name,
      categoryName,
      slotCount,
      accessType,
      variant,
    });
    assign("name", name);
    assign("slug", slugifyAiText(name));
    assign("description", description);
    return { fields: result, source: "local" };
  }

  if (resource === "flipbook-frame") {
    const name = initialName(
      contextText(context, "name"),
      imageName,
      FLIPBOOK_NAMES,
      "flipbook-frame",
      variant,
    );
    assign("name", name);
    assign("slug", slugifyAiText(name));
    return { fields: result, source: "local" };
  }

  if (resource === "pose-reference") {
    const title = initialName(
      contextText(context, "title"),
      imageName,
      POSE_TITLES,
      "pose-reference",
      variant,
    );
    const existingCategory = polishName(contextText(context, "category"));
    const category =
      existingCategory ||
      suggestPoseCategory(`${title} ${imageName ?? ""}`, variant);
    assign("title", title);
    assign("category", category);
    return { fields: result, source: "local" };
  }

  if (resource === "sticker") {
    const name = initialName(
      contextText(context, "name"),
      imageName,
      STICKER_NAMES,
      "sticker",
      variant,
    );
    assign("name", name);
    return { fields: result, source: "local" };
  }

  if (resource === "background") {
    const name = initialName(
      contextText(context, "name"),
      imageName,
      BACKGROUND_NAMES,
      "background",
      variant,
    );
    assign("name", name);
    return { fields: result, source: "local" };
  }

  if (resource === "pack") {
    const frameNames = contextStringList(context, "frameNames");
    const selectedCount = contextNumber(context, "selectedCount") ?? 0;
    const count = frameNames.length > 0 ? frameNames.length : selectedCount;

    let name = polishName(contextText(context, "name"));
    if (!name) {
      if (frameNames.length === 1) {
        const onlyFrame = frameNames[0] ?? "";
        name = pickVariant(
          [`Paket ${onlyFrame}`, `Koleksi ${onlyFrame}`],
          hashText(onlyFrame),
          variant,
        );
      } else if (count > 0) {
        name = pickVariant(
          [`Paket ${count} Frame`, `Koleksi ${count} Frame`],
          hashText(`pack|${count}|${frameNames.join("|")}`),
          variant,
        );
      } else {
        name = pickVariant(PACK_NAMES, hashText("pack"), variant);
      }
    }

    const description = buildPackDescription(
      name,
      frameNames,
      count,
      contextNumber(context, "durationDays"),
      variant,
    );
    assign("name", name);
    assign("slug", slugifyAiText(name));
    assign("description", description);
    return { fields: result, source: "local" };
  }

  // resource === "category"
  const existing = polishName(contextText(context, "name"));
  const name =
    existing || pickVariant(CATEGORY_NAMES, hashText("category"), variant);
  assign("name", name);
  return { fields: result, source: "local" };
}
