import { useEffect } from "react";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";
import type { LocationPoint } from "../services/locations";
import "leaflet/dist/leaflet.css";

interface LocationMapProps {
  position: LocationPoint;
  childName: string;
}

function MapUpdater({ position }: { position: LocationPoint }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo([position.lat, position.lng], Math.max(map.getZoom(), 16), {
      duration: 0.8,
    });
  }, [map, position.lat, position.lng]);
  return null;
}

export default function LocationMap({ position, childName }: LocationMapProps) {
  const center: [number, number] = [position.lat, position.lng];

  return (
    <div className="h-[360px] w-full overflow-hidden rounded-xl border border-black/10">
      <MapContainer center={center} zoom={16} scrollWheelZoom className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapUpdater position={position} />
        {position.accuracy != null && position.accuracy > 0 && (
          <Circle
            center={center}
            radius={position.accuracy}
            pathOptions={{ color: "#2563eb", fillColor: "#3b82f6", fillOpacity: 0.12, weight: 1 }}
          />
        )}
        <CircleMarker
          center={center}
          radius={9}
          pathOptions={{ color: "#ffffff", fillColor: "#2563eb", fillOpacity: 1, weight: 3 }}
        >
          <Popup>
            <strong>{childName}</strong>
            <br />
            Última posição conhecida
            {position.accuracy != null && <><br />Precisão informada pelo aparelho: {Math.round(position.accuracy)} m</>}
          </Popup>
        </CircleMarker>
      </MapContainer>
    </div>
  );
}
