"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  createFrameUploadUrlAction,
  type FrameFormState,
} from "@/app/admin/(panel)/frames/actions";
import { AiFillButton } from "@/components/admin/AiFillButton";
import { FRAME_STANDARD_SIZE, STORAGE_BUCKETS } from "@/lib/constants";
import { detectSlots, hasTransparentPixels } from "@/lib/frames/detect-slots";
import {
  getImageData,
  loadImage,
  loadImageFromBlob,
} from "@/lib/frames/image";
import type { FrameSlot } from "@/lib/frames/types";
import { getFrameAdminPreviewUrl } from "@/lib/frames/url";
import { prepareOverlayImage } from "@/lib/images/remove-background-ai";
import { createClient } from "@/lib/supabase/client";
import { slugify } from "@/lib/utils/slug";

import { FrameImageEditor, type FrameImageEditResult } from "./FrameImageEditor";
import { FrameUserPreview } from "./FrameUserPreview";
import { SlotEditor } from "./SlotEditor";

type CategoryOption = {
  id: number;
  name: string;
};

type FrameFormFrame = {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  access_type: "free" | "premium";
  category_id: number | null;
  width: number;
  height: number;
  slots: FrameSlot[];
  image_path: string | null;
};

type FrameFormProps = {
  mode: "create" | "edit";
  categories: CategoryOption[];
  action: (state: FrameFormState, formData: FormData) => Promise<FrameFormState>;
  frame?: FrameFormFrame;
  onSuccess?: () => void;
};

const INITIAL_STATE: FrameFormState = { status: "idle" };

export function FrameForm({ mode, categories, action, frame, onSuccess }: FrameFormProps) {
  const [state, formAction, isPending] = useActionState(action, INITIAL_STATE);
  const onSuccessRef = useRef(onSuccess);

  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);

  useEffect(() => {
    if (state.status === "success") {
      onSuccessRef.current?.();
    }
  }, [state]);

  const [name, setName] = useState(frame?.name ?? "");
  const [slug, setSlug] = useState(frame?.slug ?? "");
  const [description, setDescription] = useState(frame?.description ?? "");
  const [slugTouched, setSlugTouched] = useState(mode === "edit");
  const [categoryId, setCategoryId] = useState(
    frame?.category_id !== null && frame?.category_id !== undefined
      ? String(frame.category_id)
      : "",
  );
  const [accessType, setAccessType] = useState<"free" | "premium">(
    frame?.access_type ?? "free",
  );

  const [dimensions, setDimensions] = useState({
    width: frame?.width ?? FRAME_STANDARD_SIZE.width,
    height: frame?.height ?? FRAME_STANDARD_SIZE.height,
  });
  const [slots, setSlots] = useState<FrameSlot[]>(frame?.slots ?? []);

  /* State React baru terlihat setelah render. Ref ini memastikan data slot dan
   * ukuran yang dikirim selalu versi terbaru, bahkan bila user langsung
   * menekan simpan setelah deteksi/edit. */
  const dimensionsRef = useRef({
    width: frame?.width ?? FRAME_STANDARD_SIZE.width,
    height: frame?.height ?? FRAME_STANDARD_SIZE.height,
  });
  const slotsRef = useRef<FrameSlot[]>(frame?.slots ?? []);

  const commitDimensions = (next: { width: number; height: number }) => {
    dimensionsRef.current = next;
    setDimensions(next);
  };

  const commitSlots = (next: FrameSlot[]) => {
    slotsRef.current = next;
    setSlots(next);
  };
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    frame?.image_path ? getFrameAdminPreviewUrl(frame.image_path) : null,
  );
  const [imagePath, setImagePath] = useState<string | null>(frame?.image_path ?? null);
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processProgress, setProcessProgress] = useState<{ percent: number; message: string } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  const imageRef = useRef<HTMLImageElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const uploadedPathRef = useRef<string | null>(null);
  /**
   * Salinan sinkron dari blob yang belum diunggah. State React bisa telat
   * ter-render, jadi submit harus membaca ref ini agar PNG hasil edit tidak
   * tergantikan oleh `image_path` lama.
   */
  const pendingBlobRef = useRef<Blob | null>(null);
  /** Penjaga sinkron agar klik ganda tidak memicu dua kali unggah/simpan. */
  const submittingRef = useRef(false);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (mode !== "edit" || imageRef.current || !previewUrl) {
      return;
    }
    loadImage(previewUrl, true)
      .then((image) => {
        imageRef.current = image;
      })
      .catch(() => {
        // Preview tetap tampil, hanya deteksi ulang yang tidak tersedia.
      });
  }, [mode, previewUrl]);

  /**
   * Jika aksi server gagal setelah file terunggah, server menghapus file
   * tersebut. Kosongkan penanda agar percobaan berikutnya mengunggah ulang,
   * bukan menyimpan path yang sudah tidak ada.
   */
  useEffect(() => {
    if (state.status === "error") {
      uploadedPathRef.current = null;
    }
    if (state.status !== "idle") {
      submittingRef.current = false;
    }
  }, [state]);

  const runDetection = (
    image: HTMLImageElement,
    options: { keepExistingWhenEmpty?: boolean; shapeCount?: number } = {},
  ) => {
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    commitDimensions({ width, height });

    let imageData;
    try {
      imageData = getImageData(image, width, height);
    } catch {
      setWarnings([
        "Tidak dapat membaca piksel PNG. Coba muat ulang halaman lalu deteksi ulang, atau unggah ulang PNG.",
      ]);
      return;
    }

    const hasAlpha = hasTransparentPixels(imageData);
    /* Ambang 1% terlalu besar untuk overlay beresolusi tinggi: slot kecil di
     * kanvas besar bisa ikut terbuang. 0.2% lebih aman untuk semua ukuran. */
    const detected = hasAlpha
      ? detectSlots(imageData, { minAreaRatio: 0.002 })
      : [];

    if (detected.length > 0) {
      commitSlots(detected);
    } else if (!options.keepExistingWhenEmpty) {
      commitSlots([]);
    }

    const next: string[] = [];
    if (detected.length === 0) {
      if (options.shapeCount === 0 && !options.keepExistingWhenEmpty) {
        next.push(
          "Tidak ada bentuk slot satu warna yang ditemukan otomatis. Tambahkan slot manual atau gunakan Edit PNG.",
        );
      } else if (!hasAlpha) {
        next.push(
          "PNG tidak memiliki area transparan. Slot foto tidak dapat dideteksi otomatis; tambahkan slot manual.",
        );
      } else if (options.keepExistingWhenEmpty) {
        next.push(
          "Deteksi otomatis tidak menemukan slot baru. Slot manual yang sudah ada tetap dipertahankan.",
        );
      } else {
        next.push(
          "Tidak ada slot yang terdeteksi otomatis. Tambahkan slot secara manual atau gunakan Edit PNG.",
        );
      }
    }
    if (
      width !== FRAME_STANDARD_SIZE.width ||
      height !== FRAME_STANDARD_SIZE.height
    ) {
      next.push(
        `Ukuran frame ${width}×${height} berbeda dari standar ${FRAME_STANDARD_SIZE.width}×${FRAME_STANDARD_SIZE.height}. Pastikan ini disengaja.`,
      );
    }
    setWarnings(next);
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setFileError(null);
    if (!file) {
      return;
    }
    if (file.type !== "image/png" && !file.name.toLowerCase().endsWith(".png")) {
      setFileError("File overlay harus berformat PNG.");
      event.target.value = "";
      return;
    }

    let nextBlob: Blob = file;
    let shapeCount: number | null = null;
    setIsProcessing(true);
    setProcessProgress({ percent: 0, message: "Menyiapkan…" });
    try {
      const result = await prepareOverlayImage(file, (percent, message) => {
        setProcessProgress({ percent, message });
      });
      nextBlob = result.blob;
      shapeCount = result.shapeCount;
    } catch (processError) {
      setFileError(
        `Deteksi bentuk slot gagal: ${
          processError instanceof Error ? processError.message : "kesalahan tidak dikenal"
        }. PNG asli tetap dipakai.`,
      );
    } finally {
      setIsProcessing(false);
      setProcessProgress(null);
    }

    try {
      const { image, objectUrl } = await loadImageFromBlob(nextBlob);
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      objectUrlRef.current = objectUrl;
      imageRef.current = image;
      setPreviewUrl(objectUrl);
      pendingBlobRef.current = nextBlob;
      setPendingBlob(nextBlob);
      setImagePath(null);
      uploadedPathRef.current = null;
      setIsEditorOpen(false);
      setImageFile(file);
      runDetection(image, { shapeCount: shapeCount ?? undefined });
    } catch {
      setFileError("Gagal membaca gambar.");
    }
  };

  const handleApplyEdit = async (result: FrameImageEditResult) => {
    const { image, objectUrl } = await loadImageFromBlob(result.blob);
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    objectUrlRef.current = objectUrl;
    imageRef.current = image;
    setPreviewUrl(objectUrl);
    pendingBlobRef.current = result.blob;
    setPendingBlob(result.blob);
    setImagePath(null);
    uploadedPathRef.current = null;
    setImageFile(
      (current) =>
        new File([result.blob], current?.name ?? "overlay.png", {
          type: "image/png",
        }),
    );
    commitDimensions({ width: result.width, height: result.height });
    commitSlots(result.slots);
    setFileError(null);
    setWarnings(
      result.slots.length === 0
        ? ["Belum ada slot. Hapus area slot lalu terapkan ulang."]
        : [],
    );
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    /* Ref dipakai agar klik ganda dalam frame yang sama tetap terblokir,
     * meskipun state React belum sempat berubah. */
    if (submittingRef.current || isPending || isUploading) {
      return;
    }

    const form = event.currentTarget;
    /* Baca blob dari ref: hasil "Edit PNG" bisa belum ter-render saat tombol
     * simpan ditekan, dan tanpa ini edit tersebut diam-diam tidak tersimpan. */
    const blob = pendingBlobRef.current;
    if (!blob && !imagePath) {
      setFileError("File PNG overlay wajib diunggah.");
      return;
    }

    submittingRef.current = true;
    setFileError(null);

    void (async () => {
      const formData = new FormData(form);
      /* Timpa nilai hidden input dengan versi ref agar hasil deteksi/edit
       * terbaru tidak pernah tertinggal oleh render React yang belum selesai. */
      formData.set("slots", JSON.stringify(slotsRef.current));
      formData.set("width", String(dimensionsRef.current.width));
      formData.set("height", String(dimensionsRef.current.height));
      let dispatched = false;

      try {
        if (blob) {
          setIsUploading(true);
          let path = uploadedPathRef.current;
          if (!path) {
            const target = await createFrameUploadUrlAction(slug);
            if ("error" in target) {
              setFileError(target.error);
              return;
            }

            const supabase = createClient();
            const { error } = await supabase.storage
              .from(STORAGE_BUCKETS.frames)
              .uploadToSignedUrl(target.path, target.token, blob, {
                contentType: "image/png",
              });
            if (error) {
              setFileError(`Gagal mengunggah PNG: ${error.message}`);
              return;
            }

            path = target.path;
            uploadedPathRef.current = path;
          }

          formData.set("image_path", path);
          setImagePath(path);
        }

        startTransition(() => {
          formAction(formData);
        });
        dispatched = true;
      } catch {
        setFileError("Gagal mengunggah PNG. Coba lagi.");
      } finally {
        setIsUploading(false);
        /* Bila aksi tidak pernah dikirim (mis. unggah gagal), buka penjaga
         * sekarang. Bila sudah dikirim, efek `state` yang akan membukanya
         * setelah server selesai. */
        if (!dispatched) {
          submittingRef.current = false;
        }
      }
    })();
  };

  const getFrameAiContext = () => ({
    name,
    slug,
    description,
    categoryName:
      categories.find((category) => String(category.id) === categoryId)?.name ??
      null,
    slotCount: slotsRef.current.length,
    accessType,
    width: dimensionsRef.current.width,
    height: dimensionsRef.current.height,
    imageName: imageFile?.name ?? "",
  });

  const handleNameChange = (value: string) => {
    setName(value);
    if (!slugTouched && mode === "create") {
      setSlug(slugify(value));
    }
  };

  const handleRedetect = () => {
    setFileError(null);
    if (imageRef.current) {
      runDetection(imageRef.current, { keepExistingWhenEmpty: true });
      return;
    }

    if (!previewUrl) {
      setFileError("Pratinjau overlay belum siap. Unggah PNG terlebih dahulu.");
      return;
    }

    void (async () => {
      try {
        const image = await loadImage(previewUrl, true);
        imageRef.current = image;
        runDetection(image, { keepExistingWhenEmpty: true });
      } catch {
        setFileError(
          "Gagal memuat ulang overlay untuk deteksi. Coba unggah ulang PNG.",
        );
      }
    })();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {state.status === "error" && state.message ? (
        <p className="rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700">
          {state.message}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1 text-sm">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <label
              htmlFor="frame-name"
              className="font-medium text-neutral-700"
            >
              Nama Frame
            </label>
            <AiFillButton
              resource="frame"
              fields={["name", "slug", "description"]}
              context={getFrameAiContext}
              image={imageFile}
              imageName={imageFile?.name}
              imagePath={imageFile ? null : imagePath}
              label="Isi nama & deskripsi"
              onFill={(values) => {
                if (values.name) {
                  const nextName = values.name.slice(0, 120);
                  setName(nextName);
                  if (!slugTouched && mode === "create") {
                    setSlug(
                      values.slug
                        ? values.slug.slice(0, 80)
                        : slugify(nextName),
                    );
                  }
                } else if (values.slug && !slugTouched && mode === "create") {
                  setSlug(values.slug.slice(0, 80));
                }
                if (values.description !== undefined) {
                  setDescription(values.description.slice(0, 400));
                }
              }}
            />
          </div>
          <input
            id="frame-name"
            name="name"
            value={name}
            onChange={(event) => handleNameChange(event.target.value)}
            required
            className="rounded-lg border border-neutral-300 px-3 py-2"
          />
        </div>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-neutral-700">Slug (opsional)</span>
          <input
            name="slug"
            value={slug}
            onChange={(event) => {
              setSlugTouched(true);
              setSlug(event.target.value);
            }}
            placeholder="otomatis dari nama"
            className="rounded-lg border border-neutral-300 px-3 py-2"
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-neutral-700">Kategori</span>
          <select
            name="category_id"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            className="rounded-lg border border-neutral-300 px-3 py-2"
          >
            <option value="">Tanpa kategori</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-neutral-700">Tipe Akses</span>
          <select
            name="access_type"
            value={accessType}
            onChange={(event) =>
              setAccessType(event.target.value as "free" | "premium")
            }
            className="rounded-lg border border-neutral-300 px-3 py-2"
          >
            <option value="free">Gratis</option>
            <option value="premium">Premium (masuk paket)</option>
          </select>
          <span className="text-xs text-neutral-500">
            Frame premium hanya bisa dipakai lewat paket dan kode ruang.
          </span>
        </label>
      </div>

      <div className="rounded-xl border border-neutral-200 p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="frame-description"
            className="text-sm font-medium text-neutral-700"
          >
            Deskripsi Frame{" "}
            <span className="font-normal text-neutral-500">
              (opsional, tampil di katalog)
            </span>
          </label>
          <AiFillButton
            resource="frame"
            fields={["description"]}
            context={getFrameAiContext}
            image={imageFile}
            imageName={imageFile?.name}
            imagePath={imageFile ? null : imagePath}
            label="Buat deskripsi"
            onFill={(values) => {
              if (values.description !== undefined) {
                setDescription(values.description.slice(0, 400));
              }
            }}
          />
        </div>
        <textarea
          id="frame-description"
          name="description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={400}
          rows={3}
          placeholder="Klik Buat otomatis untuk mengisi deskripsi dari nama, kategori, dan jumlah slot frame."
          className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
        />
        <div className="mt-1 flex flex-wrap justify-between gap-2 text-xs text-neutral-500">
          <span>
            Otomatis mengikuti nama, kategori, jumlah slot, dan tipe akses.
          </span>
          <span className="tabular-nums">{description.length}/400</span>
        </div>
      </div>

      <div className="rounded-xl border border-neutral-200 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-neutral-800">
              {mode === "create" ? "Unggah Overlay PNG" : "Overlay PNG"}
            </h2>
            <p className="text-xs text-neutral-500">
              Lubang transparan pada PNG menjadi slot foto.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPreviewOpen(true)}
              disabled={!previewUrl || isProcessing}
              title={
                previewUrl
                  ? "Lihat tampilan frame dari sisi user sebelum disimpan."
                  : "Unggah PNG overlay dulu untuk mencoba preview sebagai user."
              }
              className="rounded-lg bg-[#2A0A0A] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#140606] disabled:opacity-50"
            >
              Preview sebagai User
            </button>
            <button
              type="button"
              onClick={() => setIsEditorOpen(true)}
              disabled={!previewUrl || isUploading || isPending || isProcessing}
              className="rounded-lg bg-[#BF3131] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#a52929] disabled:opacity-50"
            >
              Edit PNG
            </button>
            <button
              type="button"
              onClick={handleRedetect}
              disabled={!previewUrl || isUploading || isPending || isProcessing}
              className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 disabled:opacity-50"
            >
              Deteksi Ulang Slot
            </button>
          </div>
        </div>

        <input
          type="file"
          accept="image/png"
          disabled={isProcessing || isUploading}
          onChange={handleFileChange}
          className="block w-full text-sm text-neutral-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#BF3131] file:px-4 file:py-2 file:text-white disabled:opacity-60"
        />
        {isProcessing && processProgress ? (
          <p className="mt-2 text-sm font-medium text-[#BF3131]">
            {processProgress.message} {processProgress.percent}%
          </p>
        ) : null}
        {mode === "edit" ? (
          <p className="mt-1 text-xs text-neutral-500">
            Biarkan kosong jika tidak ingin mengganti overlay.
          </p>
        ) : null}
        <p className="mt-2 text-xs text-neutral-500">
          Bentuk slot (kotak, bulat, atau bentuk lain yang mayoritas satu
          warna) dibuat transparan otomatis saat diunggah. Latar dan dekorasi
          lain tetap. Slot bisa dirapikan lewat Edit PNG (Magic Wand, Kotak
          Slot, Kuas Hapus) atau Kuas Kembalikan.
        </p>
        {isUploading ? (
          <p className="mt-2 text-sm text-neutral-600">
            Mengunggah PNG ke storage...
          </p>
        ) : null}
        {!isUploading && (pendingBlob || imagePath) ? (
          <p className="mt-2 text-sm text-green-700">PNG siap disimpan.</p>
        ) : null}
        {fileError ? <p className="mt-2 text-sm text-red-600">{fileError}</p> : null}

        <div className="mt-4 grid gap-6 md:grid-cols-2">
          <SlotEditor
            imageUrl={previewUrl}
            width={dimensions.width}
            height={dimensions.height}
            slots={slots}
            onChange={commitSlots}
          />

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium text-neutral-700">Lebar (px)</span>
                <input
                  type="number"
                  value={dimensions.width}
                  readOnly
                  className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium text-neutral-700">Tinggi (px)</span>
                <input
                  type="number"
                  value={dimensions.height}
                  readOnly
                  className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2"
                />
              </label>
            </div>

            {warnings.length > 0 ? (
              <ul className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                {warnings.map((warning) => (
                  <li key={warning}>• {warning}</li>
                ))}
              </ul>
            ) : null}

            <p className="text-sm">
              <span className="inline-flex items-center rounded-full bg-[#FEF3E2] px-3 py-1 font-semibold text-[#BF3131]">
                {slots.length} Slot
              </span>
              <span className="ml-2 text-xs text-neutral-500">
                terdeteksi / diatur manual.
              </span>
            </p>
          </div>
        </div>
      </div>

      <input type="hidden" name="width" value={dimensions.width} />
      <input type="hidden" name="height" value={dimensions.height} />
      <input type="hidden" name="slots" value={JSON.stringify(slots)} />
      <input type="hidden" name="image_path" value={imagePath ?? ""} />

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={isPending || isUploading || isProcessing || (!pendingBlob && !imagePath)}
          className="rounded-lg bg-[#BF3131] px-5 py-2 font-medium text-white hover:bg-[#a52929] disabled:opacity-60"
        >
          {isPending
            ? "Menyimpan..."
            : isUploading
              ? "Mengunggah..."
              : isProcessing
                ? "Memproses..."
                : mode === "create"
                ? "Simpan Frame"
                : "Perbarui Frame"}
        </button>
      </div>

      {isEditorOpen ? (
        <FrameImageEditor
          key={previewUrl ?? "none"}
          open
          imageUrl={previewUrl}
          initialSlots={slots}
          onClose={() => setIsEditorOpen(false)}
          onApply={handleApplyEdit}
        />
      ) : null}

      {isPreviewOpen ? (
        <FrameUserPreview
          name={name}
          imageUrl={previewUrl}
          width={dimensions.width}
          height={dimensions.height}
          slots={slots}
          accessType={accessType}
          onClose={() => setIsPreviewOpen(false)}
        />
      ) : null}
    </form>
  );
}
