import { MapContainer, TileLayer, Marker, Popup, Circle } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Link } from "react-router-dom";
import { tk } from "../lib.jsx";

const pin = (price, available) => L.divIcon({
  className: "",
  html: `<div class="map-pin ${available ? "" : "off"}">${tk(price)}</div>`,
  iconSize: [56, 26], iconAnchor: [28, 26],
});
const me = L.divIcon({ className: "", html: '<div class="map-me"></div>', iconSize: [18, 18], iconAnchor: [9, 9] });

export default function MapView({ items, center, radius, height = 560 }) {
  return (
    <div className="map-wrap" style={{ height }}>
      <MapContainer center={[center.lat, center.lng]} zoom={13} style={{ height: "100%", width: "100%" }} scrollWheelZoom>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {radius && <Circle center={[center.lat, center.lng]} radius={radius * 1000} pathOptions={{ color: "#2563eb", weight: 1, fillOpacity: 0.05 }} />}
        <Marker position={[center.lat, center.lng]} icon={me}><Popup>You are here</Popup></Marker>
        {items.map((i) => (
          <Marker key={i.id} position={[i.lat, i.lng]} icon={pin(i.pricePerDay, i.available)}>
            <Popup>
              <b>{i.title}</b><br />{tk(i.pricePerDay)}/day · deposit {tk(i.deposit)}<br />
              <Link to={"/item/" + i.id}>View item →</Link>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
