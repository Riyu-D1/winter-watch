"use client";

import { useEffect, useRef } from "react";
import L, { type LayerGroup, type Map as LeafletMap, type Marker } from "leaflet";
import "leaflet/dist/leaflet.css";
import { DEFAULT_MAP_CENTER } from "@/lib/demo-seed";
import { STATUS_META, getHouseholdState } from "@/lib/status";
import type { Alert, Household } from "@/lib/types";
import type { HouseholdMapProps } from "./HouseholdMap";

type AlertRef = Pick<Alert, "startedAt"> | null | undefined;

function buildIcon(household: Household, selected: boolean, activeAlert?: AlertRef) {
  const state = getHouseholdState(household, activeAlert);
  const meta = STATUS_META[state];
  const classes = [
    "ww-marker",
    `ww-marker--${state}`,
    household.priority ? "is-priority" : "",
    selected ? "is-selected" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return L.divIcon({
    className: "ww-marker-wrap",
    html: `<span class="${classes}" aria-hidden="true">${meta.glyph}${
      household.priority ? '<span class="ww-marker__star">★</span>' : ""
    }</span>`,
    iconSize: [38, 50],
    iconAnchor: [19, 48],
    popupAnchor: [0, -44],
  });
}

function buildPopup(household: Household, activeAlert?: AlertRef): HTMLElement {
  const state = getHouseholdState(household, activeAlert);
  const meta = STATUS_META[state];
  const root = document.createElement("div");
  root.className = "ww-popup";

  const name = document.createElement("strong");
  name.textContent = household.displayName;
  const detail = document.createElement("small");
  detail.textContent = `${meta.glyph} ${meta.label}${household.priority ? " · priority household" : ""}`;

  root.append(name, detail);
  return root;
}

/**
 * Leaflet map with OpenStreetMap tiles and status pins.
 * Pins use colour, a symbol and a native title; the text legend sits below the map.
 */
export function HouseholdMapInner({ households, activeAlert, selectedId, onSelect, className }: HouseholdMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const markersRef = useRef<Map<string, Marker>>(new Map());
  const fittedSignatureRef = useRef("");
  const onSelectRef = useRef(onSelect);
  const lastSelectedRef = useRef<string | null>(null);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: [DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng],
      zoom: 16,
      zoomControl: true,
      scrollWheelZoom: false,
      keyboard: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    mapRef.current = map;
    layerRef.current = L.layerGroup().addTo(map);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => map.invalidateSize());
      resizeObserver.observe(container);
    }
    const invalidateTimer = window.setTimeout(() => map.invalidateSize(), 120);

    return () => {
      window.clearTimeout(invalidateTimer);
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      markersRef.current.clear();
      fittedSignatureRef.current = "";
      lastSelectedRef.current = null;
    };
  }, []);

  // Redraw markers whenever households or the selected pin changes.
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    markersRef.current.clear();

    for (const household of households) {
      const state = getHouseholdState(household, activeAlert);
      const meta = STATUS_META[state];
      const marker = L.marker([household.lat, household.lng], {
        icon: buildIcon(household, household.id === selectedId, activeAlert),
        title: `${household.displayName} — ${meta.label}${household.priority ? " (priority)" : ""}`,
        alt: `${household.displayName}, ${meta.label}${household.priority ? ", priority household" : ""}`,
        keyboard: true,
        riseOnHover: true,
      });

      marker.bindPopup(buildPopup(household, activeAlert), { closeButton: false, offset: [0, -2], minWidth: 150 });
      marker.on("click", () => onSelectRef.current?.(household.id));
      marker.addTo(layer);
      markersRef.current.set(household.id, marker);
    }

    const signature = households
      .map((household) => `${household.id}:${household.lat.toFixed(5)}:${household.lng.toFixed(5)}`)
      .sort()
      .join("|");

    if (signature !== fittedSignatureRef.current) {
      fittedSignatureRef.current = signature;
      if (households.length === 0) {
        map.setView([DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng], 15);
      } else if (households.length === 1) {
        map.setView([households[0].lat, households[0].lng], 17);
      } else {
        map.fitBounds(
          L.latLngBounds(households.map((household) => [household.lat, household.lng] as [number, number])),
          { padding: [42, 42], maxZoom: 17 },
        );
      }
    }
  }, [households, selectedId, activeAlert]);

  // When a home is chosen from the list, bring its pin into view and open its label.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (selectedId === lastSelectedRef.current) return;
    lastSelectedRef.current = selectedId ?? null;
    if (!selectedId) return;

    const marker = markersRef.current.get(selectedId);
    if (!marker) return;
    map.panTo(marker.getLatLng(), { animate: true });
    marker.openPopup();
  }, [selectedId, households]);

  return (
    <div
      ref={containerRef}
      className={`isolate ${className ?? "h-[360px] w-full sm:h-[420px]"}`}
      aria-label="Street map with a pin for each household"
    />
  );
}
