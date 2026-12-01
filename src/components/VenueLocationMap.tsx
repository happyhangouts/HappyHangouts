import React, { useEffect, useMemo, useState } from "react";
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useMap,
} from "@vis.gl/react-google-maps";
import { MapPin, Navigation, ShieldCheck } from "lucide-react";

export interface HangoutHubPin {
  id: string;
  name: string;
  city: "Gurugram" | "Delhi";
  lat: number;
  lng: number;
  summary: string;
  activities: string[];
}

export const NCR_PUBLIC_HUBS: HangoutHubPin[] = [
  {
    id: "cyberhub",
    name: "DLF CyberHub",
    city: "Gurugram",
    lat: 28.495,
    lng: 77.0895,
    summary: "Courtyard cafés, chess & startup conversations",
    activities: ["Coffee & conversations", "Gaming", "Business & startup discussions"],
  },
  {
    id: "sec29",
    name: "Sector 29 Courts",
    city: "Gurugram",
    lat: 28.4682,
    lng: 77.062,
    summary: "Badminton, pickleball & evening sports rallies",
    activities: ["Sports & fitness"],
  },
  {
    id: "tau_devi_lal",
    name: "Tau Devi Lal Park",
    city: "Gurugram",
    lat: 28.4426,
    lng: 77.0398,
    summary: "Morning 5K track runs & sunrise stretches",
    activities: ["Sports & fitness", "Walks & outdoor activities"],
  },
  {
    id: "aravalli",
    name: "Aravalli Ridge Trail",
    city: "Gurugram",
    lat: 28.4744,
    lng: 77.0984,
    summary: "Weekend ridge hikes & dawn trail walks",
    activities: ["Travel & exploration", "Walks & outdoor activities"],
  },
  {
    id: "ave32",
    name: "32nd Avenue Cafés",
    city: "Gurugram",
    lat: 28.4604,
    lng: 77.0537,
    summary: "Board games, food tastings & courtyard meetups",
    activities: ["Food experiences", "Gaming", "Coffee & conversations"],
  },
  {
    id: "lodhi",
    name: "Lodhi Garden & Art District",
    city: "Delhi",
    lat: 28.5931,
    lng: 77.2197,
    summary: "Morning jogs, street art & heritage photo walks",
    activities: ["Art & photography", "Walks & outdoor activities", "Sports & fitness"],
  },
  {
    id: "khan_market",
    name: "Khan Market Cafés",
    city: "Delhi",
    lat: 28.6003,
    lng: 77.227,
    summary: "Rapid café chess, lattes & book chats",
    activities: ["Coffee & conversations", "Gaming", "Food experiences"],
  },
  {
    id: "siri_fort",
    name: "Siri Fort Complex",
    city: "Delhi",
    lat: 28.5535,
    lng: 77.2179,
    summary: "Floodlit pickleball, badminton & fitness sessions",
    activities: ["Sports & fitness"],
  },
  {
    id: "sunder_nursery",
    name: "Sunder Nursery Park",
    city: "Delhi",
    lat: 28.5959,
    lng: 77.2454,
    summary: "Heritage walks, music picnics & golden-hour photos",
    activities: ["Art & photography", "Music & entertainment", "Travel & exploration"],
  },
  {
    id: "sanjay_van",
    name: "Sanjay Van Trail",
    city: "Delhi",
    lat: 28.5326,
    lng: 77.1778,
    summary: "Forest trail walks & weekend resets",
    activities: ["Travel & exploration", "Walks & outdoor activities"],
  },
];

export function resolveVenueCoordinates(venueText: string): {
  lat: number;
  lng: number;
  matchedName: string;
} {
  const lower = (venueText || "").toLowerCase();
  const matched = NCR_PUBLIC_HUBS.find(
    (hub) =>
      lower.includes(hub.name.toLowerCase().split(" ")[0]) ||
      lower.includes(hub.id.replace("_", " ")) ||
      (hub.id === "ave32" && lower.includes("32nd")) ||
      (hub.id === "tau_devi_lal" && (lower.includes("tau") || lower.includes("52"))) ||
      (hub.id === "cyberhub" && lower.includes("cyber")) ||
      (hub.id === "sec29" && lower.includes("29"))
  );
  if (matched) {
    return { lat: matched.lat, lng: matched.lng, matchedName: matched.name };
  }
  if (lower.includes("delhi")) {
    return { lat: 28.5931, lng: 77.2197, matchedName: venueText || "New Delhi Public Zone" };
  }
  return { lat: 28.4744, lng: 77.0725, matchedName: venueText || "Gurugram Public Zone" };
}

function MapViewportSync({
  center,
  zoom,
}: {
  center: { lat: number; lng: number };
  zoom: number;
}) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    map.panTo(center);
    map.setZoom(zoom);
  }, [map, center.lat, center.lng, zoom]);
  return null;
}

interface VenueLocationMapProps {
  mode: "discover" | "active-hangout";
  cityFilter?: "all" | "Gurugram" | "Delhi";
  venueLabel?: string;
  peerSharedCoords?: { lat: number; lng: number; peerName: string } | null;
  onSelectHub?: (hub: HangoutHubPin) => void;
  heightClass?: string;
}

export default function VenueLocationMap({
  mode,
  cityFilter = "all",
  venueLabel = "",
  peerSharedCoords = null,
  onSelectHub,
  heightClass = "h-[240px] sm:h-[280px]",
}: VenueLocationMapProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";
  const [selectedHub, setSelectedHub] = useState<HangoutHubPin | null>(null);

  const visibleHubs = useMemo(() => {
    if (cityFilter === "all") return NCR_PUBLIC_HUBS;
    return NCR_PUBLIC_HUBS.filter((h) => h.city === cityFilter);
  }, [cityFilter]);

  const resolvedVenue = useMemo(
    () => resolveVenueCoordinates(venueLabel),
    [venueLabel]
  );

  const cameraTarget = useMemo(() => {
    if (mode === "active-hangout") {
      return {
        center: { lat: resolvedVenue.lat, lng: resolvedVenue.lng },
        zoom: 14,
      };
    }
    if (selectedHub) {
      return {
        center: { lat: selectedHub.lat, lng: selectedHub.lng },
        zoom: 13.5,
      };
    }
    if (cityFilter === "Gurugram") {
      return { center: { lat: 28.468, lng: 77.068 }, zoom: 12.2 };
    }
    if (cityFilter === "Delhi") {
      return { center: { lat: 28.575, lng: 77.218 }, zoom: 12 };
    }
    return { center: { lat: 28.532, lng: 77.145 }, zoom: 10.8 };
  }, [mode, resolvedVenue, selectedHub, cityFilter]);

  const mapsDirUrl =
    mode === "active-hangout"
      ? `https://www.google.com/maps/dir/?api=1&destination=${resolvedVenue.lat},${resolvedVenue.lng}`
      : selectedHub
      ? `https://www.google.com/maps/dir/?api=1&destination=${selectedHub.lat},${selectedHub.lng}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          cityFilter === "all" ? "Gurugram and New Delhi public hangout zones" : `${cityFilter} public parks and cafes`
        )}`;

  if (!apiKey) {
    return (
      <div
        className={`relative w-full ${heightClass} rounded-2xl bg-gradient-to-br from-[#011C92] to-[#0A2EB8] text-white p-5 flex flex-col justify-between overflow-hidden`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#3DAAFC] inline-flex items-center gap-1.5">
            <MapPin className="w-4 h-4" />
            <span>{mode === "active-hangout" ? resolvedVenue.matchedName : "Verified NCR Hangout Zones"}</span>
          </span>
          <a
            href={mapsDirUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-bold text-[#FFC83D] hover:underline inline-flex items-center gap-1"
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>Directions</span>
          </a>
        </div>
        <div className="flex flex-wrap gap-2">
          {visibleHubs.slice(0, 5).map((hub) => (
            <button
              key={hub.id}
              type="button"
              onClick={() => onSelectHub?.(hub)}
              className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold cursor-pointer"
            >
              {hub.name}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative w-full ${heightClass} rounded-2xl overflow-hidden border border-[#0A2EB8]/15 bg-[#EBF2FF]`}>
      <APIProvider apiKey={apiKey} libraries={["marker"]}>
        <GoogleMap
          defaultCenter={cameraTarget.center}
          defaultZoom={cameraTarget.zoom}
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={["gmp_mcp_codeassist_v1_aistudio"]}
          gestureHandling="cooperative"
          disableDefaultUI={true}
          zoomControl={true}
          className="w-full h-full"
          style={{ width: "100%", height: "100%" }}
        >
          <MapViewportSync center={cameraTarget.center} zoom={cameraTarget.zoom} />

          {mode === "discover" &&
            visibleHubs.map((hub) => {
              const active = selectedHub?.id === hub.id;
              return (
                <AdvancedMarker
                  key={hub.id}
                  position={{ lat: hub.lat, lng: hub.lng }}
                  title={`${hub.name} (${hub.city})`}
                  onClick={() => {
                    setSelectedHub(hub);
                    onSelectHub?.(hub);
                  }}
                >
                  <div
                    className={`px-2.5 py-1 rounded-full border-2 border-white shadow-md text-[11px] font-bold transition-transform cursor-pointer ${
                      active
                        ? "bg-[#FFC83D] text-[#0B1230] scale-110"
                        : "bg-[#0A2EB8] text-white hover:scale-105"
                    }`}
                  >
                    {hub.name.split(" ")[0]}
                  </div>
                </AdvancedMarker>
              );
            })}

          {mode === "discover" && selectedHub && (
            <InfoWindow
              position={{ lat: selectedHub.lat, lng: selectedHub.lng }}
              onCloseClick={() => setSelectedHub(null)}
            >
              <div className="p-1 max-w-[220px] text-[#0B1230] space-y-1.5">
                <p className="font-display text-sm font-extrabold">
                  {selectedHub.name}
                </p>
                <p className="text-[11px] text-[#475569] leading-snug">
                  {selectedHub.summary}
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onSelectHub?.(selectedHub)}
                    className="px-2.5 py-1 rounded-lg bg-[#0A2EB8] text-white text-[11px] font-bold cursor-pointer"
                  >
                    Explore Hub
                  </button>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${selectedHub.lat},${selectedHub.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-bold text-[#0A2EB8] underline"
                  >
                    Directions
                  </a>
                </div>
              </div>
            </InfoWindow>
          )}

          {mode === "active-hangout" && (
            <>
              <AdvancedMarker
                position={{ lat: resolvedVenue.lat, lng: resolvedVenue.lng }}
                title={venueLabel || resolvedVenue.matchedName}
              >
                <div className="flex flex-col items-center">
                  <span className="px-3 py-1 rounded-full bg-[#011C92] border-2 border-[#3DAAFC] text-white text-[11px] font-extrabold shadow-lg whitespace-nowrap">
                    Meetup Spot · {resolvedVenue.matchedName}
                  </span>
                </div>
              </AdvancedMarker>

              {peerSharedCoords && (
                <AdvancedMarker
                  position={{ lat: peerSharedCoords.lat, lng: peerSharedCoords.lng }}
                  title={`${peerSharedCoords.peerName} live pin`}
                >
                  <span className="px-2.5 py-1 rounded-full bg-[#19C37D] border-2 border-white text-[#0B1230] text-[11px] font-extrabold shadow-md whitespace-nowrap">
                    {peerSharedCoords.peerName.split(" ")[0]} Live
                  </span>
                </AdvancedMarker>
              )}
            </>
          )}
        </GoogleMap>
      </APIProvider>

      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
        <span className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/95 backdrop-blur-sm border border-[#0A2EB8]/15 text-[11px] font-bold text-[#0B1230] shadow-xs">
          <ShieldCheck className="w-3.5 h-3.5 text-[#19C37D]" />
          <span>Public Meetup Zones Only</span>
        </span>
        <a
          href={mapsDirUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#011C92]/92 text-white text-[11px] font-bold shadow-xs hover:bg-[#0A2EB8]"
        >
          <Navigation className="w-3 h-3 text-[#FFC83D]" />
          <span>Directions</span>
        </a>
      </div>
    </div>
  );
}
