"use client";

/**
 * Mapa del campus con la ubicación del alumno en tiempo real.
 *
 * Usa Leaflet con mapas de OpenStreetMap. La ubicación viene del navegador
 * (`watchPosition`), se queda en este componente y nunca se envía a la API.
 * Leaflet necesita `window`, así que se importa al montar el componente y solo
 * lo descarga quien abre esta página.
 *
 * Si no hay GPS, permiso o buena precisión (típico en una computadora), el
 * mapa sigue siendo útil: el buscador funciona y "Estoy aquí" fija el punto de
 * partida a mano.
 */
import "leaflet/dist/leaflet.css";
import "./campus-map.css";

import type { Circle, CircleMarker, Map as LeafletMap, Marker } from "leaflet";
import { LocateFixed, MapPin, Navigation, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  CAMPUS_CENTER,
  CAMPUS_PLACES,
  CAMPUS_RADIUS_M,
  distanceMeters,
  formatDistance,
  LOW_ACCURACY_M,
  placeByKey,
  walkingRouteUrl,
} from "@/config/campus";

/** Posición del alumno; `accuracy` es `null` cuando la eligió a mano. */
interface Fix {
  lat: number;
  lng: number;
  accuracy: number | null;
}

/** En qué va la ubicación: ninguna, buscando, en vivo, elegida a mano o con un problema. */
type GeoState = "idle" | "locating" | "live" | "manual" | "denied" | "lost" | "unsupported";

/** Zoom para ver el campus completo y para acercarse a un edificio. */
const CAMPUS_ZOOM = 17;
const DETAIL_ZOOM = 18;

/** Quita acentos y mayúsculas para que "modulo" encuentre "Módulo". */
function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Respeta a quien pidió reducir las animaciones en su sistema. */
function animationsAllowed(): boolean {
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Mapa, panel de ubicación y buscador. `initialPlaceKey` viene de `?edificio=X`. */
export function CampusMap({ initialPlaceKey }: { initialPlaceKey?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const markersRef = useRef(new Map<string, Marker>());
  const dotRef = useRef<CircleMarker | null>(null);
  const ringRef = useRef<Circle | null>(null);
  const watchIdRef = useRef<number | null>(null);
  // Seguir a la persona mientras camina; se apaga si mueve el mapa o elige un destino
  const followRef = useRef(false);
  // La primera posición encuadra el mapa; las siguientes solo lo desplazan
  const framedRef = useRef(false);

  const [ready, setReady] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);
  const [geo, setGeo] = useState<GeoState>("idle");
  const [fix, setFix] = useState<Fix | null>(null);
  const [selectedKey, setSelectedKey] = useState(() => placeByKey(initialPlaceKey)?.key);
  const [query, setQuery] = useState("");

  const selected = placeByKey(selectedKey);
  const insideCampus = fix ? distanceMeters(fix, CAMPUS_CENTER) <= CAMPUS_RADIUS_M : false;

  const results = useMemo(() => {
    const term = normalize(query.trim());
    return CAMPUS_PLACES.filter((p) => normalize(p.name).includes(term));
  }, [query]);

  // Crea el mapa una sola vez y lo destruye al salir de la página.
  useEffect(() => {
    let cancelled = false;
    const markers = markersRef.current;

    import("leaflet")
      .then((L) => {
        // React pudo desmontar el componente mientras se descargaba Leaflet
        if (cancelled || !containerRef.current) return;
        leafletRef.current = L;
        // Sin animación de zoom: al terminarla, Leaflet regresa a su centro y descartaría un destino elegido durante ella
        const map = L.map(containerRef.current, { center: CAMPUS_CENTER, zoom: CAMPUS_ZOOM, maxZoom: 19, zoomAnimation: false });
        mapRef.current = map;
        map.attributionControl.setPrefix(false);

        // La atribución a OpenStreetMap es obligatoria por su licencia
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        })
          .on("tileerror", () => setMapFailed(true))
          .on("tileload", () => setMapFailed(false))
          .addTo(map);

        for (const place of CAMPUS_PLACES) {
          const isModule = place.kind === "modulo";
          const size = !isModule ? 14 : place.key.length > 2 ? 40 : 24;
          const marker = L.marker([place.lat, place.lng], {
            title: place.name,
            alt: place.name,
            icon: L.divIcon({
              className: isModule ? "campus-place" : "campus-place campus-place--servicio",
              html: isModule ? place.key : "",
              iconSize: [size, size === 40 ? 24 : size],
            }),
          })
            .bindTooltip(place.name)
            .on("click", () => {
              followRef.current = false;
              setSelectedKey(place.key);
            })
            .addTo(map);
          markers.set(place.key, marker);
        }

        // Quien arrastra el mapa quiere explorar: deja de seguirlo hasta que pida centrar
        map.on("dragstart", () => {
          followRef.current = false;
        });

        // Leaflet solo detecta cambios de la ventana, no del menú lateral al plegarse
        const observer = new ResizeObserver(() => map.invalidateSize());
        observer.observe(containerRef.current);
        map.on("unload", () => observer.disconnect());
        setReady(true);
      })
      .catch(() => setMapFailed(true));

    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      dotRef.current = null;
      ringRef.current = null;
      markers.clear();
    };
  }, []);

  // Apaga el GPS al salir de la página para no gastar batería.
  useEffect(
    () => () => {
      if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current);
    },
    [],
  );

  // Resalta el destino y lleva el mapa hacia él.
  useEffect(() => {
    if (!ready) return;
    for (const [key, marker] of markersRef.current) marker.getElement()?.classList.toggle("is-selected", key === selectedKey);
    const place = placeByKey(selectedKey);
    if (place) mapRef.current?.setView([place.lat, place.lng], DETAIL_ZOOM, { animate: animationsAllowed() });
  }, [ready, selectedKey]);

  // Dibuja a la persona y mueve el mapa según su posición.
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!ready || !map || !L || !fix) return;
    const point: [number, number] = [fix.lat, fix.lng];

    if (!dotRef.current || !ringRef.current) {
      ringRef.current = L.circle(point, { radius: 0, color: "#1f6fe5", weight: 1, fillOpacity: 0.12, interactive: false }).addTo(map);
      dotRef.current = L.circleMarker(point, { radius: 8, color: "#ffffff", weight: 3, fillColor: "#1f6fe5", fillOpacity: 1, interactive: false }).addTo(map);
    }
    dotRef.current.setLatLng(point);
    ringRef.current.setLatLng(point).setRadius(fix.accuracy ?? 0);

    const animate = animationsAllowed();
    if (!framedRef.current) {
      framedRef.current = true;
      // Fuera del campus se ven ambos, para ubicar el camino de llegada
      if (distanceMeters(fix, CAMPUS_CENTER) <= CAMPUS_RADIUS_M) map.setView(point, DETAIL_ZOOM, { animate });
      else map.fitBounds(L.latLngBounds([point, [CAMPUS_CENTER.lat, CAMPUS_CENTER.lng]]), { padding: [40, 40], animate });
    } else if (followRef.current) {
      map.panTo(point, { animate });
    }
  }, [ready, fix]);

  /** Deja de escuchar el GPS, si estaba encendido. */
  function stopWatching() {
    if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current);
    watchIdRef.current = null;
  }

  /** En móvil los controles quedan bajo el mapa: al usarlos, lo vuelve a poner a la vista. */
  function showMap() {
    containerRef.current?.scrollIntoView({ block: "nearest", behavior: animationsAllowed() ? "smooth" : "auto" });
  }

  /** Pide permiso (solo tras el toque del usuario) y empieza a seguir la posición. */
  function startLocating() {
    // Los navegadores solo permiten la ubicación en HTTPS o localhost
    if (!window.isSecureContext || !("geolocation" in navigator)) {
      setGeo("unsupported");
      return;
    }
    stopWatching();
    followRef.current = true;
    framedRef.current = false;
    setGeo("locating");
    showMap();
    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        setFix({ lat: latitude, lng: longitude, accuracy });
        setGeo("live");
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          stopWatching();
          setGeo("denied");
        } else {
          // Sin señal por ahora: el navegador sigue intentando y se conserva la última posición
          setGeo("lost");
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
  }

  /** Vuelve a centrar el mapa en la persona y a seguirla. */
  function recenter() {
    if (!fix || !mapRef.current) return;
    followRef.current = true;
    mapRef.current.setView([fix.lat, fix.lng], DETAIL_ZOOM, { animate: animationsAllowed() });
    showMap();
  }

  /** Elige un destino de la lista y lo muestra; en móvil, el mapa queda arriba de la lista. */
  function choosePlace(key: string) {
    followRef.current = false;
    setSelectedKey(key);
    showMap();
  }

  /** Usa el lugar elegido como posición de la persona, cuando el GPS no sirve. */
  function setManualPosition() {
    if (!selected) return;
    stopWatching();
    followRef.current = false;
    framedRef.current = true;
    setFix({ lat: selected.lat, lng: selected.lng, accuracy: null });
    setGeo("manual");
    setSelectedKey(undefined);
  }

  // Botón principal según el estado: ubicarse, recentrar o reintentar
  const primaryAction =
    (geo === "live" || geo === "lost") && fix
      ? { label: "Centrar en mí", onClick: recenter }
      : { label: geo === "manual" ? "Usar mi ubicación" : geo === "idle" ? "Ubicarme" : geo === "locating" ? "Buscando…" : "Reintentar", onClick: startLocating };

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_340px]">
      <div className="st-surface scroll-mt-4 overflow-hidden">
        {/* `isolate` evita que las capas de Leaflet queden encima de los menús del portal */}
        <div ref={containerRef} role="application" aria-label="Mapa del campus CUCEI" className="campus-map isolate h-[58dvh] min-h-[320px] w-full lg:h-[calc(100dvh-13rem)]" />
        {mapFailed && (
          <p role="alert" className="border-t border-border px-4 py-2.5 text-[13px] text-muted-foreground">
            No se pudo cargar parte del mapa. Revisa tu conexión; el buscador sigue funcionando.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-4">
        {/* --- Tu ubicación --- */}
        <section className="st-surface flex flex-col gap-3 p-4">
          <h2 className="text-[15px] font-semibold">Tu ubicación</h2>
          <p role="status" className="text-[13px] text-muted-foreground">
            <GeoMessage geo={geo} fix={fix} insideCampus={insideCampus} />
          </p>
          <Button type="button" onClick={primaryAction.onClick} disabled={geo === "locating"} className="w-full">
            <LocateFixed aria-hidden />
            {primaryAction.label}
          </Button>
          <p className="text-xs text-muted-foreground">
            Tu ubicación solo se usa en tu dispositivo: CuceiCORE no la guarda ni la recibe. Los mapas se descargan de OpenStreetMap, que recibe la zona que estás viendo.
          </p>
        </section>

        {/* --- Destino elegido --- */}
        {selected && (
          <section className="st-surface flex flex-col gap-3 p-4">
            <div>
              <h2 className="text-[15px] font-semibold">{selected.name}</h2>
              {fix && <p className="text-[13px] text-muted-foreground">A {formatDistance(distanceMeters(fix, selected))} de ti, en línea recta</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <a href={walkingRouteUrl(selected)} target="_blank" rel="noreferrer" className={buttonVariants({ size: "sm" })}>
                <Navigation aria-hidden />
                Ruta a pie
              </a>
              <Button type="button" variant="outline" size="sm" onClick={setManualPosition}>
                <MapPin aria-hidden />
                Estoy aquí
              </Button>
            </div>
          </section>
        )}

        {/* --- Buscador: la forma de usar el mapa sin ubicación, con teclado o lector de pantalla --- */}
        <section className="st-surface flex flex-col overflow-hidden">
          <div className="relative p-3">
            <Search aria-hidden className="absolute top-1/2 left-6 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar un edificio o servicio" placeholder="Buscar módulo o servicio" className="pl-9" />
          </div>
          {results.length === 0 ? (
            <p className="px-4 pb-4 text-[13px] text-muted-foreground">No encontramos ese lugar.</p>
          ) : (
            <ul className="max-h-72 overflow-y-auto border-t border-border lg:max-h-[calc(100dvh-34rem)] lg:min-h-48">
              {results.map((place) => (
                <li key={place.key}>
                  <button
                    type="button"
                    onClick={() => choosePlace(place.key)}
                    aria-pressed={place.key === selectedKey}
                    className="w-full px-4 py-2.5 text-left text-sm transition-colors hover:bg-foreground/[0.04] aria-pressed:bg-highlight/20 aria-pressed:font-semibold"
                  >
                    {place.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

/** Texto del estado de la ubicación; siempre dice qué hacer si algo falla. */
function GeoMessage({ geo, fix, insideCampus }: { geo: GeoState; fix: Fix | null; insideCampus: boolean }) {
  switch (geo) {
    case "idle":
      return "Toca Ubicarme para verte en el mapa. El navegador te pedirá permiso.";
    case "locating":
      return "Buscando tu ubicación…";
    case "manual":
      return "Elegiste tu posición a mano. Para ver la distancia, busca tu destino.";
    case "denied":
      return "No diste permiso de ubicación. Actívalo en los ajustes del navegador para este sitio y reintenta, o busca dónde estás y toca Estoy aquí.";
    case "unsupported":
      return "Este navegador o conexión no permite usar la ubicación (se necesita HTTPS). Busca dónde estás y toca Estoy aquí.";
    case "lost":
      return fix ? "Perdimos la señal; se muestra tu última posición." : "No pudimos obtener tu ubicación. Prueba al aire libre o busca dónde estás y toca Estoy aquí.";
    case "live": {
      if (!fix) return "Buscando tu ubicación…";
      const accuracy = fix.accuracy ?? 0;
      const where = insideCampus ? "Estás en el campus" : `Estás a ${formatDistance(distanceMeters(fix, CAMPUS_CENTER))} del campus`;
      return accuracy > LOW_ACCURACY_M
        ? `${where}, pero tu ubicación es aproximada (±${formatDistance(accuracy)}), algo común en computadoras. Si no coincide, busca dónde estás y toca Estoy aquí.`
        : `${where}. Precisión: ±${formatDistance(accuracy)}.`;
    }
  }
}
