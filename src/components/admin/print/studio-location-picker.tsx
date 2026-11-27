"use client";

import "leaflet/dist/leaflet.css";

import * as L from "leaflet";
import { useCallback, useEffect, useRef, useState } from "react";

const INPUT_CLASS =
  "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-[#BF3131] focus:outline-none focus:ring-2 focus:ring-[#BF3131]/15";

const SECONDARY_BTN =
  "inline-flex items-center justify-center rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium text-neutral-700 transition hover:bg-neutral-50 disabled:opacity-50";

type GeocodeResult = { label: string; lat: number; lng: number };

function pinIcon(): L.DivIcon {
  return L.divIcon({
    className: "",
    html: `<span style="display:block;width:26px;height:26px;border-radius:9999px 9999px 9999px 2px;transform:rotate(-45deg);background:#BF3131;border:3px solid #FFFBF3;box-shadow:0 3px 10px rgba(42,10,10,0.4);"></span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 24],
  });
}

/**
 * Pilih lokasi studio lewat peta. Alamat lengkap tidak diketik manual: selalu
 * diambil dari titik pin (klik peta, geser pin, atau pilih hasil pencarian).
 */
export function StudioLocationPicker({
  initialLat,
  initialLng,
  initialAddress,
}: {
  initialLat: number;
  initialLng: number;
  initialAddress: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const requestRef = useRef(0);

  const [point, setPoint] = useState({ lat: initialLat, lng: initialLng });
  const [address, setAddress] = useState(initialAddress);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const commit = useCallback(
    async (lat: number, lng: number, syncAddress: boolean, zoom?: number) => {
      setPoint({ lat, lng });
      markerRef.current?.setLatLng([lat, lng]);
      const map = mapRef.current;
      if (map) {
        // Satu panggilan untuk geser + zoom: kalau zoom diubah terpisah
        // (setZoom setelah panTo), Leaflet membatalkan animasi geser dan
        // layar tertinggal di posisi lama.
        if (zoom) map.setView([lat, lng], zoom, { animate: true });
        else map.panTo([lat, lng], { animate: true });
      }

      if (!syncAddress) return;
      // Pin dipindah langsung di peta: hasil pencarian lama sudah tidak relevan.
      setResults([]);
      setError(null);
      const sequence = ++requestRef.current;
      try {
        const response = await fetch(`/api/print/geocode?lat=${lat}&lng=${lng}`);
        const data = (await response.json()) as {
          success?: boolean;
          label?: string;
        };
        if (sequence !== requestRef.current) return;
        if (response.ok && data.success && data.label) {
          setAddress(data.label);
          setError(null);
        } else {
          setError("Alamat titik ini tidak terbaca. Geser pin sedikit lagi.");
        }
      } catch {
        setError("Alamat titik ini tidak terbaca. Geser pin sedikit lagi.");
      }
    },
    [],
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: [initialLat, initialLng],
      zoom: 16,
      scrollWheelZoom: false,
    });
    mapRef.current = map;

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
    }).addTo(map);

    const marker = L.marker([initialLat, initialLng], {
      icon: pinIcon(),
      draggable: true,
      title: "Lokasi studio",
    }).addTo(map);
    markerRef.current = marker;

    marker.on("dragend", () => {
      const next = marker.getLatLng();
      void commit(next.lat, next.lng, true);
    });
    map.on("click", (event: L.LeafletMouseEvent) => {
      void commit(event.latlng.lat, event.latlng.lng, true);
    });

    const timer = window.setTimeout(() => map.invalidateSize(), 120);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Posisi awal sengaja dibaca sekali saat mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runSearch = async () => {
    if (searching) return;
    const term = query.trim();
    if (term.length < 4) {
      setResults([]);
      setError("Ketik minimal 4 karakter alamat.");
      return;
    }

    setSearching(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/print/geocode?q=${encodeURIComponent(term)}`,
      );
      const data = (await response.json()) as {
        success?: boolean;
        results?: GeocodeResult[];
        message?: string;
      };
      if (!response.ok || !data.success) {
        setResults([]);
        setError(data.message ?? "Gagal mencari alamat.");
        return;
      }
      const found = data.results ?? [];
      setResults(found);
      if (found.length === 0) {
        setError("Alamat tidak ditemukan. Coba kata kunci lain.");
      }
    } catch {
      setError("Gagal mencari alamat.");
    } finally {
      setSearching(false);
    }
  };

  const selectResult = (result: GeocodeResult) => {
    setResults([]);
    setQuery("");
    setAddress(result.label);
    setError(null);
    void commit(result.lat, result.lng, false, 17);
  };

  const clearResults = () => {
    setResults([]);
    setError(null);
  };

  return (
    <div className="space-y-3">
      <input type="hidden" name="studio_lat" value={point.lat.toFixed(6)} />
      <input type="hidden" name="studio_lng" value={point.lng.toFixed(6)} />

      {/* Sengaja bukan <form>: komponen ini hidup di dalam form pengaturan
          cetak, dan form bersarang membuat tombol Cari ikut men-submit
          halaman. Enter ditangani manual di input. */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void runSearch();
              }
              if (event.key === "Escape") clearResults();
            }}
            placeholder="Cari alamat, mis. Jl. Caringin No.274 Bandung"
            aria-label="Cari alamat studio"
            enterKeyHint="search"
            autoComplete="off"
            className={`${INPUT_CLASS} pr-9`}
          />
          {query ? (
            <button
              type="button"
              onClick={clearResults}
              aria-label="Bersihkan pencarian"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700"
            >
              <span aria-hidden="true" className="block text-sm leading-none">
                ×
              </span>
            </button>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => void runSearch()}
          disabled={searching}
          className={SECONDARY_BTN}
        >
          {searching ? "Mencari…" : "Cari"}
        </button>
      </div>

      {results.length > 0 ? (
        <div className="overflow-hidden rounded-lg border border-neutral-300 bg-white">
          <p className="border-b border-neutral-200 bg-neutral-50 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
            {results.length} hasil — pilih salah satu
          </p>
          <ul className="max-h-48 divide-y divide-neutral-200 overflow-y-auto">
            {results.map((result) => (
              <li key={`${result.lat}-${result.lng}`}>
                <button
                  type="button"
                  onClick={() => selectResult(result)}
                  className="group flex w-full items-start justify-between gap-3 px-3 py-2 text-left text-xs text-neutral-700 transition hover:bg-[#FFFBF3]"
                >
                  <span>{result.label}</span>
                  <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.08em] text-neutral-400 group-hover:text-[#BF3131]">
                    Pilih
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {error ? <p className="text-[11px] text-red-700">{error}</p> : null}

      <div
        ref={containerRef}
        className="h-[280px] w-full overflow-hidden rounded-lg border border-neutral-300 bg-neutral-100"
      />

      <p className="text-[11px] text-neutral-500">
        Klik peta, geser pin, atau pilih hasil pencarian. Alamat lengkap di
        bawah terisi otomatis dari titik tersebut — tidak perlu diketik.
      </p>

      <input type="hidden" name="studio_address" value={address} />

      <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2.5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
          Alamat terisi otomatis
        </p>
        <p className="mt-1 text-sm leading-relaxed text-neutral-800">
          {address || "Klik peta untuk mengambil alamat dari titik pin."}
        </p>
      </div>

      <p className="font-mono text-[11px] text-neutral-500">
        {point.lat.toFixed(6)}, {point.lng.toFixed(6)}
      </p>
    </div>
  );
}
