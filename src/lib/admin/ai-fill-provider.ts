import "server-only";

import { STORAGE_BUCKETS } from "@/lib/constants";
import { createAdminClient } from "@/lib/supabase/admin";

import {
  AI_FILL_LIMITS,
  generateAiFillLocal,
  slugifyAiText,
  truncateAiText,
  type AiFillField,
  type AiFillRequest,
  type AiFillResource,
  type AiFillResult,
} from "./ai-fill";

/**
 * Integrasi opsional ke model bahasa (Gemini atau OpenAI-compatible).
 *
 * Tanpa API key, fitur tetap berjalan memakai generator lokal di
 * `ai-fill.ts`. Bila key tersedia, model menerima konteks form + gambar
 * (bila ada) lalu hasilnya tetap divalidasi dan dibatasi panjangnya.
 */

type ProviderConfig =
  | { kind: "gemini"; apiKey: string; model: string; provider: string }
  | {
      kind: "openai";
      apiKey: string;
      model: string;
      baseUrl: string;
      provider: string;
    };

const PROVIDER_TIMEOUT_MS = 15_000;

const RESOURCE_IMAGE_BUCKETS: Partial<Record<AiFillResource, string>> = {
  frame: STORAGE_BUCKETS.frames,
  "pose-reference": STORAGE_BUCKETS.poseReferences,
  sticker: STORAGE_BUCKETS.stickers,
  background: STORAGE_BUCKETS.boothBackgrounds,
};

function imageMimeFromPath(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

/**
 * Ambil gambar yang sudah tersimpan (mode edit) lewat service role agar
 * model AI tetap bisa menyesuaikan isian dengan gambar lama tanpa CORS.
 */
async function loadStoredImageDataUrl(
  resource: AiFillResource,
  path: string,
): Promise<string | null> {
  const bucket = RESOURCE_IMAGE_BUCKETS[resource];
  if (!bucket) return null;
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.storage.from(bucket).download(path);
    if (error || !data || data.size > 6 * 1024 * 1024) return null;
    const bytes = new Uint8Array(await data.arrayBuffer());
    const mime =
      data.type.startsWith("image/") ? data.type : imageMimeFromPath(path);
    return `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`;
  } catch {
    return null;
  }
}

const RESOURCE_LABELS: Record<AiFillResource, string> = {
  frame: "Frame Photobooth",
  "flipbook-frame": "Tipe Frame Flipbook",
  "pose-reference": "Referensi Pose",
  sticker: "Sticker",
  background: "Latar Booth",
  pack: "Paket Premium",
  category: "Kategori Frame",
};

const RESOURCE_GUIDES: Record<AiFillResource, string> = {
  frame:
    "Frame photobooth. Isi nama yang singkat dan menarik, slug URL, serta deskripsi katalog 1–3 kalimat yang menyebut nama, kategori, jumlah slot, dan tipe akses.",
  "flipbook-frame":
    "Tipe frame flipbook. Isi nama tipe yang singkat dan slug URL yang sesuai.",
  "pose-reference":
    "Referensi pose untuk kamera booth/flipbook. Isi judul pose yang jelas dan singkat (mis. Tunjuk Kamera) serta kategori pendek (mis. Lucu, Elegan, Berdua).",
  sticker:
    "Sticker dekorasi untuk editor booth. Isi nama sticker yang singkat, deskriptif, dan menarik sesuai gambar.",
  background:
    "Latar belakang untuk mengganti latar foto booth. Isi nama latar yang singkat dan deskriptif sesuai suasana gambar (mis. Tirai Merah, Studio Klasik).",
  pack:
    "Paket frame premium. Isi nama paket, slug URL, dan deskripsi 2–3 kalimat yang menjelaskan isi paket, jumlah frame, dan masa aktif.",
  category:
    "Kategori katalog frame. Isi satu nama kategori yang pendek dan relevan.",
};

function trimEnv(value: string | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

function resolveProvider(): ProviderConfig | null {
  const genericKey = trimEnv(process.env.AI_API_KEY);
  if (genericKey) {
    return {
      kind: "openai",
      apiKey: genericKey,
      model:
        trimEnv(process.env.AI_MODEL) ||
        trimEnv(process.env.OPENAI_MODEL) ||
        "gpt-4o-mini",
      baseUrl: (
        trimEnv(process.env.AI_BASE_URL) ||
        trimEnv(process.env.OPENAI_BASE_URL) ||
        "https://api.openai.com/v1"
      ).replace(/\/+$/, ""),
      provider: trimEnv(process.env.AI_PROVIDER_NAME) || "AI",
    };
  }

  const geminiKey =
    trimEnv(process.env.GEMINI_API_KEY) ||
    trimEnv(process.env.GOOGLE_GENERATIVE_AI_API_KEY);
  if (geminiKey) {
    return {
      kind: "gemini",
      apiKey: geminiKey,
      model: trimEnv(process.env.GEMINI_MODEL) || "gemini-3.5-flash-lite",
      provider: "Gemini",
    };
  }

  const openaiKey = trimEnv(process.env.OPENAI_API_KEY);
  if (openaiKey) {
    return {
      kind: "openai",
      apiKey: openaiKey,
      model: trimEnv(process.env.OPENAI_MODEL) || "gpt-4o-mini",
      baseUrl: (
        trimEnv(process.env.OPENAI_BASE_URL) || "https://api.openai.com/v1"
      ).replace(/\/+$/, ""),
      provider: "OpenAI",
    };
  }

  return null;
}

function parseImageDataUrl(
  value: string | null | undefined,
): { mimeType: string; data: string } | null {
  if (!value) return null;
  const match = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(value.trim());
  if (!match) return null;
  return {
    mimeType: match[1]?.toLowerCase() ?? "image/jpeg",
    data: match[2] ?? "",
  };
}

function buildPrompt(request: AiFillRequest): string {
  const limits = AI_FILL_LIMITS[request.resource];
  const fieldSpec = request.fields
    .map(
      (field) =>
        `- ${field} (maksimal ${limits[field] ?? 500} karakter)`,
    )
    .join("\n");
  const context = request.context ?? {};
  const contextJson = JSON.stringify(context, null, 2);
  const imageInfo = request.imageDataUrl
    ? "Gambar aset terlampir. Gunakan isi gambar sebagai acuan utama untuk mengisi nama/kategori/deskripsi."
    : "Tidak ada gambar terlampir. Gunakan konteks teks, nama file, dan field yang sudah diisi.";
  const fileNameLine = request.imageName
    ? `Nama file gambar: ${request.imageName}\n`
    : "";

  return [
    `Kamu adalah asisten admin untuk PanoriCam (photobooth Indonesia).`,
    `Jenis data: ${RESOURCE_LABELS[request.resource]}.`,
    `Panduan: ${RESOURCE_GUIDES[request.resource]}`,
    "",
    "Field yang harus diisi (key JSON harus persis sama):",
    fieldSpec,
    "",
    "Konteks form saat ini (JSON):",
    contextJson,
    "",
    `${fileNameLine}${imageInfo}`,
    "",
    "Aturan:",
    "- Balas HANYA satu objek JSON valid tanpa markdown dan tanpa penjelasan.",
    `- Sertakan semua field berikut: ${request.fields.join(", ")}.`,
    "- Semua nilai berupa string yang sudah rapi, tanpa tanda kutip tambahan.",
    "- Gunakan bahasa Indonesia yang natural, ringkas, dan ramah.",
    "- Jangan mengarang detail yang tidak didukung konteks atau gambar.",
    "- Untuk field slug, gunakan hanya huruf kecil, angka, dan tanda hubung.",
    "- Jika field sudah berisi nilai yang layak, pertahankan maknanya atau perbaiki seperlunya.",
  ].join("\n");
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  const trimmed = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");
  if (!trimmed) return null;

  const tryParse = (candidate: string): Record<string, unknown> | null => {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        !Array.isArray(parsed)
      ) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Coba potong ke kurung kurawal berikutnya di bawah.
    }
    return null;
  };

  const direct = tryParse(trimmed);
  if (direct) return direct;

  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) {
    return tryParse(trimmed.slice(start, end + 1));
  }
  return null;
}

async function requestGemini(
  config: Extract<ProviderConfig, { kind: "gemini" }>,
  request: AiFillRequest,
): Promise<Record<string, unknown> | null> {
  const image = parseImageDataUrl(request.imageDataUrl);
  const parts: Array<Record<string, unknown>> = [
    { text: buildPrompt(request) },
  ];
  if (image) {
    parts.push({
      inline_data: {
        mime_type: image.mimeType,
        data: image.data,
      },
    });
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      config.model,
    )}:generateContent?key=${encodeURIComponent(config.apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature: 0.8,
          maxOutputTokens: 700,
          responseMimeType: "application/json",
        },
      }),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    },
  );
  if (!response.ok) {
    throw new Error(`Gemini HTTP ${response.status}`);
  }

  const payload = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const text =
    payload.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("") ?? "";
  return parseJsonObject(text);
}

async function requestOpenAiCompatible(
  config: Extract<ProviderConfig, { kind: "openai" }>,
  request: AiFillRequest,
): Promise<Record<string, unknown> | null> {
  const userContent: unknown[] = [{ type: "text", text: buildPrompt(request) }];
  if (request.imageDataUrl) {
    userContent.push({
      type: "image_url",
      image_url: { url: request.imageDataUrl },
    });
  }

  const response = await fetch(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0.8,
      max_tokens: 700,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "Kamu asisten admin PanoriCam. Selalu balas dengan satu objek JSON valid sesuai field yang diminta.",
        },
        { role: "user", content: userContent },
      ],
    }),
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`${config.provider} HTTP ${response.status}`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{
      message?: {
        content?:
          | string
          | Array<{ type?: string; text?: string }>;
      };
    }>;
  };
  const rawContent = payload.choices?.[0]?.message?.content;
  const text =
    typeof rawContent === "string"
      ? rawContent
      : Array.isArray(rawContent)
        ? rawContent.map((part) => part.text ?? "").join("")
        : "";
  return parseJsonObject(text);
}

function sanitizeProviderFields(
  resource: AiFillResource,
  requested: AiFillField[],
  raw: Record<string, unknown>,
): Record<string, string> {
  const result: Record<string, string> = {};
  const limits = AI_FILL_LIMITS[resource];

  for (const field of requested) {
    const value = raw[field];
    if (typeof value !== "string") continue;
    let cleaned = value.replace(/\s+/g, " ").trim();
    if (!cleaned) continue;

    if (field === "slug") {
      cleaned = slugifyAiText(cleaned);
    } else {
      cleaned = truncateAiText(cleaned, limits[field] ?? 500);
    }
    if (cleaned) {
      result[field] = cleaned;
    }
  }

  return result;
}

/**
 * Jalankan pengisian otomatis: pakai model AI bila dikonfigurasi, dan
 * selalu fallback ke generator lokal agar tombol tidak pernah buntu.
 */
export async function generateAiFill(
  request: AiFillRequest,
): Promise<AiFillResult> {
  const local = generateAiFillLocal(request);
  const provider = resolveProvider();

  if (!provider) {
    return {
      ...local,
      note: "Mode lokal aktif (membaca nama file & isian form). Atur GEMINI_API_KEY atau OPENAI_API_KEY agar AI melihat isi gambar.",
    };
  }

  try {
    const storedImageDataUrl =
      !request.imageDataUrl && request.imagePath
        ? await loadStoredImageDataUrl(request.resource, request.imagePath)
        : null;
    const requestWithImage: AiFillRequest = storedImageDataUrl
      ? { ...request, imageDataUrl: storedImageDataUrl }
      : request;
    const rawFields =
      provider.kind === "gemini"
        ? await requestGemini(provider, requestWithImage)
        : await requestOpenAiCompatible(provider, requestWithImage);
    if (!rawFields) {
      return {
        ...local,
        note: "Model AI tidak mengembalikan JSON yang valid; dipakai mode lokal.",
      };
    }

    const aiFields = sanitizeProviderFields(
      request.resource,
      request.fields,
      rawFields,
    );
    if (Object.keys(aiFields).length === 0) {
      return {
        ...local,
        note: "Model AI tidak mengisi field yang diminta; dipakai mode lokal.",
      };
    }

    return {
      fields: { ...local.fields, ...aiFields },
      source: "ai",
      provider: provider.provider,
    };
  } catch {
    return {
      ...local,
      note: "Model AI belum bisa dihubungi; dipakai mode lokal.",
    };
  }
}
