"use client";

import "leaflet/dist/leaflet.css";

import * as L from "leaflet";
import { useEffect, useRef } from "react";

export type PrintMapPoint = {
  lat: number;
  lng: number;
};

type PrintMapProps = {
  studio: PrintMapPoint & { label: string };
  value: PrintMapPoint | null;
  onChange: (point: PrintMapPoint) => void;
  className?: string;
};

function dotIcon(color: string, ring: string): L.DivIcon {
  return L.divIcon({
    className: "",
    html: `<span style="display:block;width:18px;height:18px;border-radius:9999px;background:${color};border:3px solid ${ring};box-shadow:0 2px 8px rgba(42,10,10,0.35);"></span>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

function pinIcon(color: string): L.DivIcon {
  return L.divIcon({
    className: "",
    html: `<span style="display:block;width:26px;height:26px;border-radius:9999px 9999px 9999px 2px;transform:rotate(-45deg);background:${color};border:3px solid #FFFBF3;box-shadow:0 3px 10px rgba(42,10,10,0.4);"></span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 24],
  });
}

export function PrintMap({ studio, value, onChange, className }: PrintMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const destRef = useRef<L.Marker | null>(null);
  const lineRef = useRef<L.Polyline | null>(null);
  const onChangeRef = useRef(onChange);
  const studioRef = useRef(studio);
  const initialValueRef = useRef(value);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    studioRef.current = studio;
  }, [studio]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const start = initialValueRef.current ?? {
      lat: studio.lat,
      lng: studio.lng,
    };
    const map = L.map(container, {
      center: [start.lat, start.lng],
      zoom: 14,
      scrollWheelZoom: false,
      zoomControl: true,
    });
    mapRef.current = map;

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
    }).addTo(map);

    L.marker([studio.lat, studio.lng], {
      icon: dotIcon("#BF3131", "#FEF3E2"),
      title: studio.label,
    })
      .addTo(map)
      .bindTooltip(studio.label, { direction: "top", offset: [0, -8] });

    const setDestination = (lat: number, lng: number, notify: boolean) => {
      if (destRef.current) {
        destRef.current.setLatLng([lat, lng]);
      } else {
        const marker = L.marker([lat, lng], {
          icon: pinIcon("#2A0A0A"),
          draggable: true,
          title: "Titik alamat",
        }).addTo(map);
        marker.on("dragend", () => {
          const next = marker.getLatLng();
          onChangeRef.current({ lat: next.lat, lng: next.lng });
        });
        destRef.current = marker;
      }
      if (lineRef.current) {
        lineRef.current.setLatLngs([
          [studioRef.current.lat, studioRef.current.lng],
          [lat, lng],
        ]);
      } else {
        lineRef.current = L.polyline(
          [
            [studioRef.current.lat, studioRef.current.lng],
            [lat, lng],
          ],
          {
            color: "#BF3131",
            weight: 2,
            dashArray: "5 7",
            opacity: 0.7,
          },
        ).addTo(map);
      }
      if (notify) {
        onChangeRef.current({ lat, lng });
      }
    };

    if (initialValueRef.current) {
      setDestination(
        initialValueRef.current.lat,
        initialValueRef.current.lng,
        false,
      );
      map.fitBounds(
        [
          [studio.lat, studio.lng],
          [initialValueRef.current.lat, initialValueRef.current.lng],
        ],
        { padding: [36, 36], maxZoom: 15 },
      );
    }

    map.on("click", (event: L.LeafletMouseEvent) => {
      setDestination(event.latlng.lat, event.latlng.lng, true);
    });

    const invalidate = window.setTimeout(() => map.invalidateSize(), 120);

    return () => {
      window.clearTimeout(invalidate);
      map.remove();
      mapRef.current = null;
      destRef.current = null;
      lineRef.current = null;
    };
    // Studio & nilai awal sengaja dibaca sekali saat mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !value) return;

    let marker = destRef.current;
    if (!marker) {
      marker = L.marker([value.lat, value.lng], {
        icon: pinIcon("#2A0A0A"),
        draggable: true,
      }).addTo(map);
      marker.on("dragend", () => {
        const next = marker!.getLatLng();
        onChangeRef.current({ lat: next.lat, lng: next.lng });
      });
      destRef.current = marker;
    } else {
      const current = marker.getLatLng();
      if (
        Math.abs(current.lat - value.lat) > 1e-7 ||
        Math.abs(current.lng - value.lng) > 1e-7
      ) {
        marker.setLatLng([value.lat, value.lng]);
      }
    }

    const points: L.LatLngExpression[] = [
      [studio.lat, studio.lng],
      [value.lat, value.lng],
    ];
    if (lineRef.current) {
      lineRef.current.setLatLngs(points);
    } else {
      lineRef.current = L.polyline(points, {
        color: "#BF3131",
        weight: 2,
        dashArray: "5 7",
        opacity: 0.7,
      }).addTo(map);
    }

    map.panTo([value.lat, value.lng], { animate: true });
  }, [studio, value]);

  return (
    <div
      ref={containerRef}
      className={
        className ??
        "h-[240px] w-full overflow-hidden rounded-[2px] border border-[#BF3131]/25 bg-[#FEF3E2] sm:h-[280px]"
      }
    />
  );
}
