import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MapPin, Navigation } from 'lucide-react'

// Custom Emerald Marker Icon matching Book My Slot branding
const createMarkerIcon = () =>
  L.divIcon({
    className: 'custom-leaflet-marker',
    html: `
      <div style="transform: translate(-50%, -100%); position: relative;">
        <div style="
          width: 34px;
          height: 34px;
          background: linear-gradient(135deg, #10b981 0%, #059669 100%);
          border-radius: 50% 50% 50% 0;
          transform: rotate(-45deg);
          display: flex;
          align-items: center;
          justify-content: center;
          border: 2.5px solid #ffffff;
          box-shadow: 0 6px 16px rgba(16, 185, 129, 0.4);
        ">
          <div style="
            width: 10px;
            height: 10px;
            background: #080c14;
            border-radius: 50%;
            transform: rotate(45deg);
          "></div>
        </div>
      </div>
    `,
    iconSize: [34, 34],
    iconAnchor: [17, 34],
  })

export default function LeafletMapPicker({
  latitude,
  longitude,
  onLocationChange,
  cityName = '',
  readOnly = false,
}) {
  const mapContainerRef = useRef(null)
  const mapInstanceRef = useRef(null)
  const markerRef = useRef(null)

  const defaultLat = Number(latitude) || 12.9716 // Default Bangalore
  const defaultLng = Number(longitude) || 77.5946

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current) return
    if (mapInstanceRef.current) return // Already initialized

    const map = L.map(mapContainerRef.current, {
      center: [defaultLat, defaultLng],
      zoom: 13,
      zoomControl: true,
      attributionControl: false,
    })

    // OpenStreetMap standard tile layer
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map)

    // Add marker
    const marker = L.marker([defaultLat, defaultLng], {
      icon: createMarkerIcon(),
      draggable: !readOnly,
    }).addTo(map)

    if (!readOnly) {
      // Map click handler
      map.on('click', (e) => {
        const { lat, lng } = e.latlng
        marker.setLatLng([lat, lng])
        if (onLocationChange) {
          onLocationChange(Number(lat.toFixed(6)), Number(lng.toFixed(6)))
        }
      })

      // Marker drag handler
      marker.on('dragend', () => {
        const pos = marker.getLatLng()
        if (onLocationChange) {
          onLocationChange(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)))
        }
      })
    }

    mapInstanceRef.current = map
    markerRef.current = marker

    // Invalidate size to ensure proper rendering after container mount
    setTimeout(() => {
      map.invalidateSize()
    }, 200)

    return () => {
      map.remove()
      mapInstanceRef.current = null
      markerRef.current = null
    }
  }, [])

  // Sync external coordinate changes with marker position & map center
  useEffect(() => {
    const lat = Number(latitude)
    const lng = Number(longitude)
    if (!isNaN(lat) && !isNaN(lng) && mapInstanceRef.current && markerRef.current) {
      const currentPos = markerRef.current.getLatLng()
      if (
        Math.abs(currentPos.lat - lat) > 0.0001 ||
        Math.abs(currentPos.lng - lng) > 0.0001
      ) {
        markerRef.current.setLatLng([lat, lng])
        mapInstanceRef.current.panTo([lat, lng])
      }
    }
  }, [latitude, longitude])

  // Locate Current Position
  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.')
      return
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6))
        const lng = Number(pos.coords.longitude.toFixed(6))
        if (onLocationChange) {
          onLocationChange(lat, lng)
        }
        if (mapInstanceRef.current && markerRef.current) {
          markerRef.current.setLatLng([lat, lng])
          mapInstanceRef.current.setView([lat, lng], 15)
        }
      },
      (err) => {
        console.warn('Geolocation error:', err)
        alert('Could not determine current location. Please allow location access.')
      },
      { timeout: 10000 }
    )
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span className="flex items-center gap-1.5 font-medium text-slate-300">
          <MapPin className="w-3.5 h-3.5 text-emerald-400" />
          {readOnly
            ? 'Turf GPS Coordinates'
            : 'Click on map or drag pin to position your turf'}
        </span>
        {!readOnly && (
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer transition-colors"
          >
            <Navigation className="w-3 h-3" />
            <span>Use My Location</span>
          </button>
        )}
      </div>

      <div className="relative rounded-2xl overflow-hidden border border-slate-800 shadow-inner bg-slate-950">
        <div
          ref={mapContainerRef}
          className="w-full h-[280px] sm:h-[340px] z-10 cursor-crosshair"
        />

        <div className="absolute bottom-2 left-2 z-20 px-2.5 py-1 rounded-lg bg-slate-950/80 backdrop-blur-md border border-slate-800 text-[11px] font-mono text-slate-300 flex items-center gap-2">
          <span>Lat: {Number(latitude || 0).toFixed(4)}</span>
          <span className="text-slate-600">|</span>
          <span>Lng: {Number(longitude || 0).toFixed(4)}</span>
        </div>
      </div>
    </div>
  )
}
