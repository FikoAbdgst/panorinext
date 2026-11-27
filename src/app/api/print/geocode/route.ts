import { NextResponse } from "next/server";

/**
 * Proxy pencarian alamat ke Nominatim. Browser tidak boleh memanggil
 * Nominatim langsung karena kebijakan penggunaan mereka.
 */

type NominatimResult = {
  display_name: string;
  lat: string;
  lon: string;
  type?: string;
  addresstype?: string;
};

const USER_AGENT =
  "PanoriCam/1.0 (print order address search; panoricam5@gmail.com)";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim() ?? "";

  // Reverse geocode: dipakai pemilih lokasi studio di admin.
  const rawLat = searchParams.get("lat");
  const rawLng = searchParams.get("lng");
  if (rawLat !== null && rawLng !== null) {
    return reverseGeocode(Number(rawLat), Number(rawLng));
  }

  if (query.length < 4) {
    return NextResponse.json(
      { success: false, message: "Ketik minimal 4 karakter alamat." },
      { status: 422 },
    );
  }
  if (query.length > 160) {
    return NextResponse.json(
      { success: false, message: "Pencarian alamat terlalu panjang." },
      { status: 422 },
    );
  }

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "5");
  url.searchParams.set("countrycodes", "id");
  url.searchParams.set("addressdetails", "1");
  // Bias ke Bandung tanpa mengunci hasil.
  url.searchParams.set("viewbox", "107.45,-6.80,107.75,-7.05");
  url.searchParams.set("bounded", "0");

  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
      },
      next: { revalidate: 86400 },
    });

    if (!response.ok) {
      return NextResponse.json(
        { success: false, message: "Pencarian alamat sedang gangguan." },
        { status: 502 },
      );
    }

    const raw = (await response.json()) as NominatimResult[];
    const results = raw
      .map((item) => {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
        return {
          label: item.display_name,
          lat,
          lng,
          type: item.addresstype ?? item.type ?? null,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return NextResponse.json(
      { success: true, results },
      {
        headers: {
          "Cache-Control": "public, max-age=3600, s-maxage=86400",
        },
      },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: "Tidak bisa menghubungi layanan peta." },
      { status: 502 },
    );
  }
}

async function reverseGeocode(lat: number, lng: number) {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return NextResponse.json(
      { success: false, message: "Titik peta tidak valid." },
      { status: 422 },
    );
  }

  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("lat", String(lat));
  url.searchParams.set("lon", String(lng));
  url.searchParams.set("format", "jsonv2");

  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
      },
      next: { revalidate: 86400 },
    });
    if (!response.ok) {
      return NextResponse.json(
        { success: false, message: "Alamat titik ini tidak terbaca." },
        { status: 502 },
      );
    }

    const data = (await response.json()) as { display_name?: string };
    if (!data.display_name) {
      return NextResponse.json(
        { success: false, message: "Alamat titik ini tidak ditemukan." },
        { status: 404 },
      );
    }

    return NextResponse.json(
      { success: true, label: data.display_name },
      { headers: { "Cache-Control": "public, max-age=3600" } },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: "Tidak bisa menghubungi layanan peta." },
      { status: 502 },
    );
  }
}
