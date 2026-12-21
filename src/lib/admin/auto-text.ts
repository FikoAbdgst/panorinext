import { formatPremiumCode } from "@/lib/premium/types";

/**
 * Generator teks otomatis untuk panel admin. Sepenuhnya lokal (tanpa API key)
 * dan deterministik berdasarkan nama/kategori supaya hasilnya konsisten,
 * tetapi tetap bisa divariasikan lewat parameter `variant`.
 */

function hashText(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

function pickVariant<T>(items: readonly T[], seed: number, variant = 0): T {
  const safeIndex =
    Math.abs(seed + variant * 7) % Math.max(1, items.length);
  return items[safeIndex] ?? items[0];
}

type Occasion = {
  key: string;
  label: string;
  adjective: string;
};

const OCCASIONS: Array<{ pattern: RegExp; occasion: Occasion }> = [
  {
    pattern: /wedding|nikah|pernikahan|pengantin|bride|groom/,
    occasion: {
      key: "wedding",
      label: "pernikahan",
      adjective: "romantis dan hangat",
    },
  },
  {
    pattern: /ulang\s*tahun|birthday|ultah|bday/,
    occasion: {
      key: "birthday",
      label: "ulang tahun",
      adjective: "ceria dan penuh warna",
    },
  },
  {
    pattern: /wisuda|graduation|kelulusan/,
    occasion: {
      key: "graduation",
      label: "wisuda",
      adjective: "bangga dan berkesan",
    },
  },
  {
    pattern: /baby|bayi|maternity|hamil|shower/,
    occasion: {
      key: "baby",
      label: "keluarga & bayi",
      adjective: "lembut dan penuh kasih",
    },
  },
  {
    pattern: /keluarga|family|gathering|reuni|arisan/,
    occasion: {
      key: "family",
      label: "kebersamaan keluarga",
      adjective: "hangat dan akrab",
    },
  },
  {
    pattern: /couple|pasangan|valentine|anniversary|romantis/,
    occasion: {
      key: "couple",
      label: "pasangan",
      adjective: "manis dan romantis",
    },
  },
  {
    pattern: /lebaran|idul|fitri|natal|christmas|xmas|imlek|nyepi/,
    occasion: {
      key: "holiday",
      label: "hari raya",
      adjective: "hangat dan penuh makna",
    },
  },
  {
    pattern: /wisata|travel|liburan|holiday|jalan/,
    occasion: {
      key: "travel",
      label: "liburan",
      adjective: "ceria dan santai",
    },
  },
  {
    pattern: /lucu|fun|kawaii|aesthetic|estetik|vintage|retro|y2k|comic|meme|keren/,
    occasion: {
      key: "fun",
      label: "momen seru",
      adjective: "kekinian dan playful",
    },
  },
  {
    pattern: /event|acara|festival|konser|pameran|seminar|instansi|sekolah|kampus|komunitas/,
    occasion: {
      key: "event",
      label: "acara spesial",
      adjective: "formal namun tetap seru",
    },
  },
];

function detectOccasion(text: string): Occasion {
  const normalized = text.toLowerCase();
  for (const entry of OCCASIONS) {
    if (entry.pattern.test(normalized)) return entry.occasion;
  }
  return {
    key: "general",
    label: "spesial",
    adjective: "hangat dan berkesan",
  };
}

export type FrameDescriptionInput = {
  name: string;
  categoryName?: string | null;
  slotCount?: number;
  accessType?: "free" | "premium";
  variant?: number;
};

/**
 * Deskripsi pendek untuk katalog frame, memanfaatkan nama + kategori + jumlah
 * slot yang sudah diisi admin.
 */
export function generateFrameDescription({
  name,
  categoryName,
  slotCount,
  accessType,
  variant = 0,
}: FrameDescriptionInput): string {
  const cleanName = name.trim() || "Frame PanoriCam";
  const cleanCategory = categoryName?.trim() || "";
  const occasion = detectOccasion(`${cleanName} ${cleanCategory}`);
  const seed = hashText(`${cleanName}|${cleanCategory}|${occasion.key}`);
  const slots = slotCount && slotCount > 0 ? slotCount : null;
  const slotLine = slots
    ? pickVariant(
        [
          `Dilengkapi ${slots} slot foto yang pas untuk berpose sendiri maupun bersama teman.`,
          `Hadir dengan ${slots} slot foto supaya setiap momen bisa diabadikan sekaligus.`,
          `Tersedia ${slots} slot foto dengan susunan rapi dan siap dipakai di booth.`,
        ],
        seed + 3,
        variant,
      )
    : "Siap dipakai langsung di booth PanoriCam.";

  const opening = pickVariant(
    [
      `${cleanName} adalah frame photobooth bertema ${occasion.label} yang ${occasion.adjective}.`,
      `Abadikan momen ${occasion.label} lewat frame ${cleanName} yang ${occasion.adjective}.`,
      `Frame ${cleanName} menghadirkan suasana ${occasion.label} yang ${occasion.adjective} di setiap jepretan.`,
    ],
    seed,
    variant,
  );

  const categoryLine = cleanCategory
    ? ` Cocok untuk berbagai acara di kategori ${cleanCategory}.`
    : "";

  const accessLine =
    accessType === "premium"
      ? " Frame premium ini bisa dipakai lewat paket yang sedang aktif."
      : accessType === "free"
        ? " Gratis dipakai kapan saja di booth."
        : "";

  return `${opening} ${slotLine}${categoryLine}${accessLine}`.replace(
    /\s+/g,
    " ",
  ).trim();
}

export type GalleryCaptionInput = {
  name?: string | null;
  frameName?: string | null;
  source?: "booth" | "flipbook" | null;
  rating?: number | null;
  message?: string | null;
  variant?: number;
};

/**
 * Caption singkat untuk kartu galeri/testimoni di landing page. Mengambil
 * konteks nama tamu, frame/flipbook, rating, dan pesan yang dikirim pengguna.
 */
export function generateGalleryCaption({
  name,
  frameName,
  source,
  rating,
  message,
  variant = 0,
}: GalleryCaptionInput): string {
  const guest = name?.trim() || "Tamu PanoriCam";
  const cleanFrame = frameName?.trim() || "";
  const occasion = detectOccasion(`${cleanFrame} ${message ?? ""}`);
  const seed = hashText(
    `${guest}|${cleanFrame}|${source ?? "booth"}|${rating ?? 5}`,
  );
  const isFlipbook = source === "flipbook";
  const highRating = (rating ?? 5) >= 4;

  if (isFlipbook) {
    return pickVariant(
      [
        `${guest} menuangkan kenangan manis ke dalam flipbook — terima kasih sudah berbagi cerita! 📖✨`,
        `Halaman demi halaman flipbook ${guest} bikin senyum ikut mengembang. 💕`,
        `Momen ${occasion.label} ${guest} tersimpan rapi dalam flipbook PanoriCam! 📸💫`,
      ],
      seed,
      variant,
    );
  }

  if (cleanFrame) {
    return pickVariant(
      [
        `${guest} tampil memukau di frame ${cleanFrame} — momen ${occasion.label} jadi makin berkesan! ✨`,
        `Senyum ${guest} bareng frame ${cleanFrame} bikin suasana ${occasion.adjective}. 📸`,
        `Cerita seru ${guest} di frame ${cleanFrame} siap dikenang bareng! 💕`,
      ],
      seed,
      variant,
    );
  }

  return highRating
    ? pickVariant(
        [
          `${guest} puas berfoto di PanoriCam! Terima kasih sudah berbagi momen seru. 📸✨`,
          `Pengalaman seru ${guest} bareng PanoriCam — sampai jumpa di sesi berikutnya! 🎉`,
          `Momen manis ${guest} di PanoriCam bikin hari makin ceria. 💕`,
        ],
        seed,
        variant,
      )
    : pickVariant(
        [
          `Terima kasih ${guest} sudah berbagi cerita di PanoriCam. Kami terus berbenah! 🙏`,
          `${guest} sudah mencoba PanoriCam — masukanmu membantu kami jadi lebih baik. ✨`,
        ],
        seed,
        variant,
      );
}

export type WhatsAppReplyPurpose =
  | "transaction_pending"
  | "transaction_approved"
  | "transaction_rejected"
  | "room_code"
  | "follow_up";

export type WhatsAppReplyInput = {
  purpose: WhatsAppReplyPurpose;
  customerName?: string | null;
  itemName?: string | null;
  orderId?: string | null;
  code?: string | null;
  origin?: string | null;
  days?: number | null;
  note?: string | null;
  variant?: number;
};

/**
 * Balasan WhatsApp siap kirim untuk admin, lengkap dengan sapaan, detail
 * pesanan, langkah berikutnya, dan penutup yang ramah.
 */
export function generateWhatsAppReply({
  purpose,
  customerName,
  itemName,
  orderId,
  code,
  origin,
  days,
  note,
  variant = 0,
}: WhatsAppReplyInput): string {
  const guest = customerName?.trim();
  const greeting = guest ? `Halo kak ${guest},` : "Halo kak,";
  const product = itemName?.trim() || "PanoriCam";
  const baseUrl = (origin?.trim() || "https://panoricam.com").replace(/\/+$/, "");
  const seed = hashText(`${purpose}|${guest ?? ""}|${product}|${orderId ?? ""}`);
  const noteLine = note?.trim() ? `\n\nCatatan: ${note.trim()}` : "";

  let lines: string[];

  if (purpose === "transaction_approved") {
    const codeText = code ? formatPremiumCode(code) : "";
    const highlight = pickVariant(
      [
        "pembayaran sudah kami verifikasi dan pesananmu aktif. 🎉",
        "sudah kami cek, pembayarannya masuk dan siap dipakai. ✨",
      ],
      seed,
      variant,
    );
    lines = [
      `${greeting} ${highlight}`,
      "",
      `Pesanan: *${product}*`,
      ...(orderId ? [`Order ID: ${orderId}`] : []),
      ...(codeText ? [`Kode akses Ruang Premium: *${codeText}*`] : []),
      ...(codeText
        ? [
            `Buka: ${baseUrl}/premium/room`,
            "",
            "Masukkan kode tersebut untuk membuka ruang premium. Kode aktif sejak pertama kali dipakai.",
          ]
        : [
            "Silakan lanjutkan sesi foto melalui tautan yang sudah kamu terima.",
          ]),
      "Kalau ada kendala, balas chat ini ya.",
    ];
  } else if (purpose === "transaction_rejected") {
    lines = [
      `${greeting} terima kasih sudah mengirim bukti pembayaran untuk pesanan *${product}*.`,
      ...(orderId ? [`Order ID: ${orderId}`] : []),
      "",
      pickVariant(
        [
          "Maaf, bukti pembayaran yang kami terima belum bisa diverifikasi. Boleh kirim ulang foto atau tangkapan layar yang lebih jelas?",
          "Mohon maaf, bukti pembayaran tersebut belum sesuai sehingga belum bisa kami setujui. Silakan kirim ulang bukti yang lebih jelas ya.",
        ],
        seed,
        variant,
      ),
      "",
      "Setelah bukti baru masuk, kami akan segera cek kembali. Terima kasih atas pengertiannya 🙏",
    ];
  } else if (purpose === "room_code") {
    const codeText = code ? formatPremiumCode(code) : "-";
    lines = [
      `${greeting} berikut kode Ruang Premium untuk paket *${product}*:`,
      "",
      `*${codeText}*`,
      ...(days ? ["", `Masa aktif: ${days} hari sejak kode pertama dipakai.`] : []),
      "",
      `Buka: ${baseUrl}/premium/room`,
      "Masukkan kode tersebut untuk mulai memakai frame premium. Simpan baik-baik ya, kak!",
    ];
  } else if (purpose === "transaction_pending") {
    lines = [
      `${greeting} terima kasih sudah melakukan pemesanan *${product}* dan mengirim bukti pembayaran.`,
      ...(orderId ? [`Order ID: ${orderId}`] : []),
      "",
      pickVariant(
        [
          "Pesanan sedang kami periksa. Begitu pembayaran terverifikasi, kode akses akan langsung kami kirim lewat chat ini.",
          "Bukti pembayarannya sudah kami terima dan sedang dalam pengecekan. Mohon tunggu sebentar ya, nanti kami kabari lagi.",
        ],
        seed,
        variant,
      ),
      "",
      "Kalau ada pertanyaan, cukup balas chat ini. Terima kasih sudah memilih PanoriCam! 📸",
    ];
  } else {
    lines = [
      `${greeting} semoga harimu menyenangkan! Ini admin PanoriCam.`,
      "",
      pickVariant(
        [
          `Kami ingin memastikan pengalaman foto dengan ${product} sudah berjalan lancar. Ada kendala atau pertanyaan yang bisa kami bantu?`,
          `Terima kasih sudah memakai ${product} di PanoriCam! Kalau ada masukan atau butuh bantuan, balas chat ini ya.`,
        ],
        seed,
        variant,
      ),
      "",
      "Salam hangat,\nAdmin PanoriCam",
    ];
  }

  return `${lines.join("\n")}${noteLine}`;
}
