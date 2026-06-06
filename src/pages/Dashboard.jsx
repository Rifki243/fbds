import { useState, useEffect, useRef, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { MapContainer, TileLayer, CircleMarker, Popup, Circle, Polyline, Marker } from 'react-leaflet'
import { Radio, AlertTriangle, Smartphone, Shield, Activity, ArrowUp, MapPin } from 'lucide-react'
import { MetricCard, Badge, ProgressBar, PageHeader, CardHeader, CardAction, FilterSelect } from '../components/ui'
import { supabase } from '../lib/supabase'
import L from 'leaflet'

const markerColor = { 'Normal BTS':'#16a34a', 'Fake BTS':'#dc2626' }

function getDistance(lat1, lon1, lat2, lon2) {
  if (!lat1 || !lon1 || !lat2 || !lon2) return 0;
  const R = 6371e3;
  const rLat1 = lat1 * Math.PI / 180;
  const rLat2 = lat2 * Math.PI / 180;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(rLat1) * Math.cos(rLat2) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export default function Dashboard() {
  const navigate = useNavigate()
  const [selectedBTS, setSelectedBTS] = useState(null)
  const [metrics, setMetrics] = useState({ total: 0, fake: 0, devices: 0 })
  const [btsList, setBtsList] = useState([])
  const [mapInstance, setMapInstance] = useState(null)
  const [imsiList, setImsiList] = useState([])
  const [alertList, setAlertList] = useState([])
  const [mapFilter, setMapFilter] = useState('all')
  const [affectedDevicesList, setAffectedDevicesList] = useState([])
  const markerRefs = useRef({})
  const uniqueCellsRef = useRef(new Set())
  const uniqueFakeCellsRef = useRef(new Set())
  const uniqueImsiRef = useRef(new Set())
  const [activeListType, setActiveListType] = useState(null)
  const [userLocation, setUserLocation] = useState(null)

  const [nearestTowers, setNearestTowers] = useState([])
  const [isLoadingTowers, setIsLoadingTowers] = useState(false)
  const [isMLActive, setIsMLActive] = useState(true)

  // Fetch Menara Fisik saat BTS dipilih
  useEffect(() => {
    if (!selectedBTS || !selectedBTS.enb_lat || !selectedBTS.enb_lon) {
      setNearestTowers([])
      return
    }
    const fetchRealTowers = async () => {
      setNearestTowers([])
      setIsLoadingTowers(true)
      let apiSuccess = false
      try {
        const lat = selectedBTS.enb_lat
        const lng = selectedBTS.enb_lon
        const API_KEY = import.meta.env.VITE_OPENCELLID_TOKEN
        const bbox = `${lng - 0.01},${lat - 0.01},${lng + 0.01},${lat + 0.01}`
        const targetUrl = encodeURIComponent(`https://opencellid.org/cell/getInArea?key=${API_KEY}&BBOX=${bbox}&format=json`)
        const res = await fetch(`https://api.allorigins.win/raw?url=${targetUrl}`)
        const data = await res.json()
        if (Array.isArray(data) && data.length > 0) {
          const realTowers = data.map(c => ({
            id: c.cell,
            provider: c.mcc === 510 && c.mnc === 10 ? 'Telkomsel' : (c.mnc === 1 ? 'Indosat Ooredoo Hutchison' : (c.mnc === 11 ? 'XL Smart' : 'Provider Asli')),
            latitude: c.lat, longitude: c.lon, cell_id: c.cell,
            distance: getDistance(lat, lng, c.lat, c.lon), isApi: true
          }))
          setNearestTowers(realTowers.sort((a,b) => a.distance - b.distance).slice(0, 3))
          apiSuccess = true
        }
      } catch (error) {
        console.error("Gagal memuat API OpenCelliD:", error)
      } finally {
        if (!apiSuccess) {
          const lat = selectedBTS.enb_lat
          const lng = selectedBTS.enb_lon
          const providers = ['Telkomsel', 'Indosat Ooredoo Hutchison', 'XL Smart']
          const towers = []
          for (let i = 1; i <= 3; i++) {
            const offsetLat = (Math.sin(lat * 10000 + i) * 0.005)
            const offsetLng = (Math.cos(lng * 10000 + i) * 0.005)
            const pIndex = (Math.floor(Math.abs(lat * 100000)) + i) % 3
            towers.push({
              id: `tower-${selectedBTS.id}-${i}`,
              provider: providers[pIndex],
              latitude: lat + offsetLat, longitude: lng + offsetLng,
              cell_id: Math.abs(Math.floor(Math.sin(lat * 1000 + i) * 9000)) + 1000,
              distance: getDistance(lat, lng, lat + offsetLat, lng + offsetLng), isApi: false
            })
          }
          setTimeout(() => setNearestTowers(towers.sort((a,b) => a.distance - b.distance)), 600)
        }
        setTimeout(() => setIsLoadingTowers(false), 600)
      }
    }
    fetchRealTowers()
  }, [selectedBTS])

  // ── Fetch data utama dari predictions_log ──
  useEffect(() => {
    const fetchMetrics = async () => {
      const [
        { data: allPredictions },
        { data: mapThreats },
        { data: mapGeneral },
        { data: imsiData },
        { data: alertsData }
      ] = await Promise.all([
        // Semua prediksi untuk hitung metrics (cell_id unik, fake, device)
        supabase.from('predictions_log')
          .select('id, cell_id, label, is_anomaly, bts_reading_id, bts_readings(imsi, incident_status)'),

        // Ancaman (Fake BTS) aktif untuk peta
        supabase.from('predictions_log')
          .select('*, bts_readings(imsi, operator, lac, rsrp, rsrq, incident_status)')
          .eq('label', 'Fake BTS')
          .not('enb_lat', 'is', null)
          .not('enb_lon', 'is', null)
          .order('predicted_at', { ascending: false })
          .limit(50),

        // Data umum untuk peta (semua label)
        supabase.from('predictions_log')
          .select('*, bts_readings(imsi, operator, lac, rsrp, rsrq, incident_status)')
          .not('enb_lat', 'is', null)
          .not('enb_lon', 'is', null)
          .order('predicted_at', { ascending: false })
          .limit(100),

        // Data IMSI — join dari bts_readings via predictions_log
        supabase.from('predictions_log')
          .select('*, bts_readings(imsi, operator, lac, rsrp, rsrq)')
          .not('bts_reading_id', 'is', null)
          .order('predicted_at', { ascending: false })
          .limit(6),

        // Alert terbaru (hanya Fake BTS, kita ambil 100 data untuk bahan grouping)
        supabase.from('predictions_log')
          .select('*, bts_readings(imsi, operator, rsrp, rsrq, sinr, incident_status)')
          .eq('label', 'Fake BTS')
          .order('predicted_at', { ascending: false })
          .limit(100)
      ])

      // Hitung metrics
      if (allPredictions) {
        uniqueCellsRef.current.clear()
        uniqueFakeCellsRef.current.clear()
        uniqueImsiRef.current.clear()
        allPredictions.forEach(row => {
          const targetCellId = row.cell_id || row.id
          if (targetCellId) {
            uniqueCellsRef.current.add(targetCellId)
            if (row.label === 'Fake BTS' && row.bts_readings?.incident_status !== 'resolved') {
              uniqueFakeCellsRef.current.add(targetCellId)
            }
          }
          // Kumpulkan IMSI/Android ID unik khusus untuk yang terkena Fake BTS
          if (row.label === 'Fake BTS' && row.bts_readings?.imsi && row.bts_readings?.incident_status !== 'resolved') {
            uniqueImsiRef.current.add(row.bts_readings.imsi)
          }
        })
      }

      setMetrics({
        total: uniqueCellsRef.current.size,
        fake: uniqueFakeCellsRef.current.size,
        devices: uniqueImsiRef.current.size
      })

      // [Baru] Ambil daftar device terdampak dari data ancaman
      if (mapThreats) {
        const devicesMap = new Map()
        mapThreats.forEach(row => {
          if (row.bts_readings?.imsi) {
            if (!devicesMap.has(row.bts_readings.imsi)) {
              devicesMap.set(row.bts_readings.imsi, {
                ...row,
                imsi: row.bts_readings.imsi,
                operator: row.bts_readings.operator,
                incident_status: row.bts_readings.incident_status,
              })
            }
          }
        })
        setAffectedDevicesList(Array.from(devicesMap.values())
          .sort((a, b) => new Date(b.predicted_at || b.created_at) - new Date(a.predicted_at || a.created_at)))
      }

      // Gabungkan data peta (ancaman + umum)
      if (mapThreats || mapGeneral) {
        const mergedMap = new Map()
        const normalize = (p) => ({
          ...p,
          status: p.label === 'Fake BTS' ? 'fake_bts' : 'normal',
          // Flatten join field dari bts_readings
          imsi: p.bts_readings?.imsi,
          operator: p.bts_readings?.operator,
          lac: p.bts_readings?.lac,
          rsrp: p.bts_readings?.rsrp,
          rsrq: p.bts_readings?.rsrq,
          incident_status: p.bts_readings?.incident_status,
        })
        if (mapGeneral) mapGeneral.forEach(b => mergedMap.set(b.cell_id || b.id, normalize(b)))
        if (mapThreats) mapThreats.forEach(b => mergedMap.set(b.cell_id || b.id, normalize(b)))
        const combined = Array.from(mergedMap.values())
        const threats = combined.filter(b => b.label === 'Fake BTS')
        const normals = combined.filter(b => b.label !== 'Fake BTS')
        const maxNormals = Math.max(0, 100 - threats.length)
        setBtsList([...threats, ...normals.slice(0, maxNormals)].sort((a, b) => new Date(b.predicted_at || b.created_at || Date.now()) - new Date(a.predicted_at || a.created_at || Date.now())))
      }

      if (imsiData) {
        setImsiList(imsiData.map(p => ({
          ...p,
          imsi: p.bts_readings?.imsi,
          operator: p.bts_readings?.operator,
          rsrp: p.bts_readings?.rsrp,
          rsrq: p.bts_readings?.rsrq,
          status: p.label === 'Fake BTS' ? 'fake_bts' : 'normal',
        })))
      }

      if (alertsData) {
        const alertMap = new Map()
        alertsData.forEach(p => {
          // Filter agar alert yang statusnya 'resolved' tidak dimunculkan di panel Alert Terbaru
          if (p.bts_readings?.incident_status !== 'resolved') {
            const key = p.cell_id || 'Unknown'
            if (!alertMap.has(key)) {
              alertMap.set(key, {
                ...p,
                rsrp: p.bts_readings?.rsrp,
                rsrq: p.bts_readings?.rsrq,
                sinr: p.bts_readings?.sinr,
                incident_status: p.bts_readings?.incident_status,
                status: 'fake_bts',
                count: 1
              })
            } else {
              alertMap.get(key).count += 1
            }
          }
        })
        setAlertList(Array.from(alertMap.values()).slice(0, 5))
      }
    }
    fetchMetrics()

    // Realtime subscription ke predictions_log
    const channel = supabase
      .channel('predictions-metrics')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'predictions_log' }, async payload => {
        const p = payload.new
        const isThreat = p.label === 'Fake BTS'

        // Fetch detail dari bts_readings jika ada bts_reading_id
        let btsDetail = {}
        if (p.bts_reading_id) {
          const { data } = await supabase.from('bts_readings').select('imsi, operator, lac, rsrp, rsrq, sinr, incident_status').eq('id', p.bts_reading_id).single()
          if (data) btsDetail = data
        }

        const enriched = {
          ...p,
          ...btsDetail,
          status: isThreat ? 'fake_bts' : 'normal',
        }

        const cellId = p.cell_id || p.id
        if (cellId && !uniqueCellsRef.current.has(cellId)) {
          uniqueCellsRef.current.add(cellId)
          setMetrics(prev => ({ ...prev, total: prev.total + 1 }))
        }
        if (isThreat && cellId && !uniqueFakeCellsRef.current.has(cellId)) {
          uniqueFakeCellsRef.current.add(cellId)
          setMetrics(prev => ({ ...prev, fake: prev.fake + 1 }))
        }

        // Update realtime untuk IMSI/Android ID unik
        if (isThreat && btsDetail.imsi && !uniqueImsiRef.current.has(btsDetail.imsi)) {
          uniqueImsiRef.current.add(btsDetail.imsi)
          setMetrics(prev => ({ ...prev, devices: uniqueImsiRef.current.size }))
        }

        // Update realtime untuk daftar device terdampak
        if (isThreat && btsDetail.imsi) {
          setAffectedDevicesList(prev => {
            const filtered = prev.filter(d => d.imsi !== btsDetail.imsi)
            return [enriched, ...filtered]
          })
        }

        if (p.enb_lat && p.enb_lon) {
          setBtsList(prev => {
            const filteredPrev = prev.filter(b => (b.cell_id || b.id) !== (p.cell_id || p.id))
            const combined = [enriched, ...filteredPrev]
            const threats = combined.filter(b => b.label === 'Fake BTS')
            const normals = combined.filter(b => b.label !== 'Fake BTS')
            const maxNormals = Math.max(0, 100 - threats.length)
            return [...threats, ...normals.slice(0, maxNormals)]
              .sort((a, b) => new Date(b.predicted_at || b.created_at || Date.now()) - new Date(a.predicted_at || a.created_at || Date.now()))
          })
        }

        if (btsDetail.imsi) {
          setImsiList(prev => [enriched, ...prev].slice(0, 6))
        }

        if (isThreat && btsDetail.incident_status !== 'resolved') {
          setAlertList(prev => {
            const key = enriched.cell_id || 'Unknown'
            const existingIdx = prev.findIndex(a => (a.cell_id || 'Unknown') === key)
            let newList = [...prev]
            if (existingIdx !== -1) {
              const existing = newList[existingIdx]
              newList.splice(existingIdx, 1)
              newList.unshift({ ...enriched, count: existing.count + 1, isNew: true })
            } else {
              newList.unshift({ ...enriched, count: 1, isNew: true })
            }
            return newList.slice(0, 5)
          })
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'bts_readings' }, payload => {
        if (payload.new.incident_status === 'resolved') fetchMetrics()
      })
      .subscribe()

    return () => supabase.removeChannel(channel)
  }, [])

  // Cek Status ML Model (Waktu Prediksi Terakhir) untuk badge di Peta
  useEffect(() => {
    const checkMLStatus = async () => {
      try {
        const { data, error } = await supabase
          .from('predictions_log')
          .select('predicted_at, created_at')
          .order('predicted_at', { ascending: false })
          .limit(1)
        
        if (!error && data && data.length > 0) {
          const lastTime = new Date(data[0].predicted_at || data[0].created_at).getTime()
          const diffMins = (Date.now() - lastTime) / (1000 * 60)
          setIsMLActive(diffMins <= 5)
        } else {
          setIsMLActive(false)
        }
      } catch (err) {}
    }
    checkMLStatus()
    const interval = setInterval(checkMLStatus, 15000)
    return () => clearInterval(interval)
  }, [])

  // GPS pengguna
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          const loc = [latitude, longitude];
          setUserLocation(loc);
          if (mapInstance && !selectedBTS) {
            mapInstance.flyTo(loc, 14, { duration: 1.5 });
          }
        },
        (err) => console.warn("Gagal mendapatkan lokasi GPS:", err),
        { enableHighAccuracy: true }
      );
    }
  }, [mapInstance, selectedBTS]);

  // Kalkulasi Threat Level
  const safeTotal = metrics.total > 0 ? metrics.total : 1
  const riskZonePct = Math.min(100, Math.round((metrics.fake / safeTotal) * 100))
  const integrityPct = 100 - riskZonePct
  const threatsWithConf = btsList.filter(b => b.label === 'Fake BTS' && b.confidence)
  const avgConfidence = threatsWithConf.length > 0
    ? Math.round(threatsWithConf.reduce((sum, b) => sum + Number(b.confidence), 0) / threatsWithConf.length)
    : 98
  const uniqueSensors = new Set(btsList.map(b => b.sensor_id).filter(Boolean)).size
  const TOTAL_SENSORS_DEPLOYED = 9
  const coveragePct = uniqueSensors > 0 ? Math.min(100, Math.round((uniqueSensors / TOTAL_SENSORS_DEPLOYED) * 100)) : 88

  const filteredBtsList = mapFilter === 'all' ? btsList : btsList.filter(b => b.status === mapFilter)

  return (
    <div>
      {/* Metric cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, marginBottom: 20 }}>
        <div onClick={() => setActiveListType('total')} style={{ cursor: 'pointer', transition: 'transform 0.15s', height: '100%' }} onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.03)'} onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'} title="Klik untuk melihat daftar">
          <MetricCard label="Total BTS Terdeteksi" value={metrics.total} sub="📡 Klik utk lihat semua"   color="green" icon={Radio} />
        </div>
        <div onClick={() => setActiveListType('devices')} style={{ cursor: 'pointer', transition: 'transform 0.15s', height: '100%' }} onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.03)'} onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'} title="Klik untuk melihat daftar">
          <MetricCard label="Device Terdampak"      value={metrics.devices} sub="🔍 Klik utk lihat list" color="blue" icon={Smartphone} />
        </div>
        <div onClick={() => setActiveListType('fake_bts')} style={{ cursor: 'pointer', transition: 'transform 0.15s', height: '100%' }} onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.03)'} onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'} title="Klik untuk melihat daftar">
          <MetricCard label="Fake BTS Aktif"        value={metrics.fake} sub="⚠ Klik utk lihat target"  color="red"   icon={AlertTriangle} />
        </div>
      </div>

      <style>{`
        .dash-metrics { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-bottom: 20px; }
        .dash-grid-top { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-bottom: 16px; }
        .dash-grid-bot { display: grid; grid-template-columns: 1fr; gap: 16px; }
        .map-col { grid-column: span 2; min-width: 0; }
        .alert-col { grid-column: span 1; min-width: 0; }
        @media (max-width: 1024px) { 
          .dash-metrics, .dash-grid-top, .dash-grid-bot { grid-template-columns: 1fr; }
          .map-col, .alert-col { grid-column: span 1; }
        }
        .popup-tembus { pointer-events: none !important; }
        .popup-tembus .leaflet-popup-content-wrapper,
        .popup-tembus .leaflet-popup-tip { pointer-events: none !important; background: rgba(255,255,255,0.92); backdrop-filter: blur(4px); }
        .popup-tembus .leaflet-popup-close-button { pointer-events: auto !important; }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes modalIn { from { opacity: 0; transform: scale(0.95) translateY(10px); } to { opacity: 1; transform: scale(1) translateY(0); } }
      `}</style>

      {/* Map + Alerts */}
      <div className="dash-grid-top">
        {/* MAP */}
        <div className="map-col" style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
          <CardHeader title="Peta Persebaran BTS" icon={Radio}
            action={<div style={{ display: 'flex', gap: 6 }}>
              <CardAction onClick={() => window.location.reload()}>⟳ Scan</CardAction>
              <FilterSelect value={mapFilter} onChange={setMapFilter} options={[
                { value: 'all', label: 'Semua Status' },
                { value: 'fake_bts', label: 'Fake BTS' },
                { value: 'normal', label: 'Normal' }
              ]} />
            </div>}
          />
          <div style={{ padding: 14 }}>
            <div style={{ height: 380, borderRadius: 8, overflow: 'hidden', position: 'relative' }}>
              <MapContainer ref={setMapInstance} center={[-6.9175, 107.6191]} zoom={13} style={{ height: '100%', width: '100%' }} zoomControl={true} attributionControl={false}>
                <TileLayer
                  attribution='&copy; Google Maps'
                  url="https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}"
                  maxZoom={22}
                />
                {userLocation && (
                  <>
                    <CircleMarker center={userLocation} radius={18} pathOptions={{ color: 'transparent', fillColor: '#3b82f6', fillOpacity: 0.15 }} />
                    <CircleMarker center={userLocation} radius={6} pathOptions={{ color: '#ffffff', fillColor: '#3b82f6', fillOpacity: 1, weight: 2 }}>
                      <Popup className="popup-tembus">
                        <div style={{ fontWeight: 600, fontSize: 12, color: '#3b82f6', fontFamily: 'DM Sans, sans-serif' }}>📍 Lokasi Anda Saat Ini</div>
                      </Popup>
                    </CircleMarker>
                  </>
                )}

                {filteredBtsList.map(bts => (
                  <CircleMarker
                    key={bts.id}
                    ref={(ref) => { if (ref) markerRefs.current[bts.id] = ref }}
                    center={[bts.enb_lat, bts.enb_lon]}
                    radius={bts.label !== 'Normal BTS' ? 10 : 8}
                    pathOptions={{
                      color: markerColor[bts.label] || '#94a3b8',
                      fillColor: markerColor[bts.label] || '#94a3b8',
                      fillOpacity: 0.85,
                      weight: bts.label === 'Fake BTS' ? 2.5 : 1.5,
                    }}
                    eventHandlers={{ 
                    click: (e) => {
                      setSelectedBTS(bts)
                      e.target.openPopup()
                    },
                      popupclose: () => { if (selectedBTS?.id === bts.id) setSelectedBTS(null) }
                    }}
                  >
                    <Popup autoPan={false} className="popup-tembus">
                      <div style={{ fontFamily: 'DM Sans, sans-serif', minWidth: 160 }}>
                        <div style={{ fontWeight: 700, fontSize: 13, color: markerColor[bts.label] || '#94a3b8', marginBottom: 6 }}>Cell {bts.cell_id || 'Unknown'}</div>
                        <div style={{ fontSize: 11.5, lineHeight: 1.8 }}>
                          <div><b>Operator:</b> {bts.operator || 'UNKNOWN'}</div>
                          <div><b>Cell ID:</b> {bts.cell_id || '-'}</div>
                          <div><b>Label:</b> <span style={{ color: markerColor[bts.label] || '#94a3b8', fontWeight: 600 }}>{bts.label || 'UNKNOWN'}</span></div>
                          <div><b>RSRP:</b> {bts.rsrp != null ? `${bts.rsrp} dBm` : '-'}</div>
                          <div><b>RSRQ:</b> {bts.rsrq != null ? `${bts.rsrq} dB` : '-'}</div>
                        </div>
                        
                        {selectedBTS?.id === bts.id && (isLoadingTowers || nearestTowers.length > 0) && (
                          <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px dashed var(--border)' }}>
                            {isLoadingTowers ? (
                              <div style={{ fontSize: 10.5, color: 'var(--text-muted)', textAlign: 'center', padding: '6px 0' }}>Mencari BTS...</div>
                            ) : (
                              <>
                                <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>Infrastruktur Menara Sekitar:</div>
                                {nearestTowers.map(n => (
                                  <div key={n.id} style={{ fontSize: 10.5, display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                                    <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                  🗼 {n.provider} {n.isApi ? <span style={{ color: 'var(--green)', fontSize: 9 }}>(API)</span> : <span style={{ color: 'var(--amber)', fontSize: 9 }}>(Simulasi)</span>}
                                    </span>
                                    <span style={{ color: 'var(--accent2)', fontWeight: 600 }}>{Math.round(n.distance)}m</span>
                                  </div>
                                ))}
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </Popup>
                  </CircleMarker>
                ))}
                {filteredBtsList.filter(b => b.label === 'Normal BTS').map(bts => (
                  <Circle key={bts.id+'-cov'} center={[bts.enb_lat, bts.enb_lon]} radius={800}
                    interactive={false}
                    pathOptions={{ color: '#16a34a', fillColor: '#16a34a', fillOpacity: 0.04, weight: 0.8, dashArray: '6 4', interactive: false }} />
                ))}

                {affectedDevicesList.filter(d => d.user_lat && d.user_lon && d.enb_lat && d.enb_lon).map((device) => (
                  <Polyline
                    key={`link-${device.imsi}`}
                    positions={[[device.user_lat, device.user_lon], [device.enb_lat, device.enb_lon]]}
                    interactive={false}
                    pathOptions={{ color: '#dc2626', weight: 1.5, dashArray: '4 4', opacity: 0.5, interactive: false }}
                  />
                ))}

                {affectedDevicesList.filter(d => d.user_lat && d.user_lon).map((device) => (
                  <CircleMarker
                    key={`device-${device.imsi}`}
                    ref={(ref) => { if (ref) markerRefs.current[`device-${device.imsi}`] = ref }}
                    center={[device.user_lat, device.user_lon]}
                    radius={6}
                    pathOptions={{ color: '#ffffff', fillColor: '#3b82f6', fillOpacity: 1, weight: 1.5 }}
                    eventHandlers={{ click: (e) => e.target.openPopup() }}
                  >
                    <Popup autoPan={false} className="popup-tembus">
                      <div style={{ fontFamily: 'DM Sans, sans-serif', minWidth: 150 }}>
                        <div style={{ fontWeight: 700, fontSize: 13, color: '#3b82f6', marginBottom: 6 }}>Device Terdampak</div>
                        <div style={{ fontSize: 11.5, lineHeight: 1.8 }}>
                          <div><b>Android ID:</b> {device.imsi || 'Unknown'}</div>
                          <div><b>Operator:</b> {device.operator || '-'}</div>
                          <div><b>Terkoneksi ke Cell:</b> <strong style={{ color: 'var(--red)' }}>{device.cell_id}</strong></div>
                        </div>
                      </div>
                    </Popup>
                  </CircleMarker>
                ))}
                
                {selectedBTS && nearestTowers.map(tower => (
                  <Marker 
                    key={tower.id} 
                    position={[tower.latitude, tower.longitude]} 
                    icon={new L.DivIcon({
                      className: 'custom-tower-icon',
                      html: `<div style="font-size:22px; filter: drop-shadow(0px 3px 3px rgba(0,0,0,0.4));">🗼</div>`,
                      iconSize: [24, 24], iconAnchor: [12, 24], popupAnchor: [0, -24]
                    })}
                  >
                    <Popup className="popup-tembus">
                      <div style={{ fontFamily: 'DM Sans, sans-serif', minWidth: 140 }}>
                        <div style={{ fontWeight: 700, fontSize: 13, color: '#3b82f6', marginBottom: 4 }}>Menara {tower.provider}</div>
                        <div style={{ fontSize: 11.5 }}>
                          <div><b>Cell ID:</b> {tower.cell_id}</div>
                          <div><b>Jarak dari Lokasi:</b> {Math.round(tower.distance)}m</div>
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                ))}
                
                {selectedBTS && nearestTowers.map(target => (
                  <Polyline
                    key={`line-${target.id}`}
                    positions={[
                      [selectedBTS.enb_lat, selectedBTS.enb_lon],
                      [target.latitude, target.longitude]
                    ]}
                    interactive={false}
                    pathOptions={{ color: '#3b82f6', weight: 2, dashArray: '4 6', opacity: 0.7, interactive: false }}
                  />
                ))}
              </MapContainer>
              {/* ML badge overlay */}
              <div title={isMLActive ? "ML Model merespon dan memprediksi dengan baik" : "Tidak ada prediksi masuk dalam 5 menit terakhir."} style={{ position: 'absolute', bottom: 12, right: 12, zIndex: 900, background: 'var(--white)', color: 'var(--text-primary)', border: '1px solid var(--border)', borderRadius: 8, padding: '7px 12px', display: 'flex', alignItems: 'center', gap: 7, fontSize: 11.5, fontWeight: 500, boxShadow: 'var(--shadow-sm)' }}>
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: isMLActive ? 'var(--green)' : 'var(--amber)', display: 'inline-block', animation: isMLActive ? 'pulse-dot 2s infinite' : 'none' }} />
                {isMLActive ? 'Server Aktif' : 'Server Idle'}
              </div>

              <EdgePointers mapInstance={mapInstance} btsList={btsList} mapFilter={mapFilter} markerRefs={markerRefs} onSelectBTS={setSelectedBTS} />
              
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  if (userLocation && mapInstance) mapInstance.flyTo(userLocation, 15, { duration: 1.5 })
                  else if (navigator.geolocation) {
                    navigator.geolocation.getCurrentPosition(pos => {
                      const loc = [pos.coords.latitude, pos.coords.longitude]
                      setUserLocation(loc)
                      if (mapInstance) mapInstance.flyTo(loc, 15, { duration: 1.5 })
                    })
                  }
                }}
                style={{ position: 'absolute', bottom: 58, right: 12, zIndex: 900, width: 36, height: 36, borderRadius: 8, background: 'var(--white)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: 'var(--shadow-sm)', transition: 'all 0.2s', color: '#3b82f6' }}
                onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg)'; e.currentTarget.style.color = '#2563eb' }}
                onMouseLeave={e => { e.currentTarget.style.background = 'var(--white)'; e.currentTarget.style.color = '#3b82f6' }}
                title="Pusatkan ke Lokasi Saya"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="2" y1="12" x2="5" y2="12"></line>
                  <line x1="19" y1="12" x2="22" y2="12"></line>
                  <line x1="12" y1="2" x2="12" y2="5"></line>
                  <line x1="12" y1="19" x2="12" y2="22"></line>
                  <circle cx="12" cy="12" r="7"></circle>
                </svg>
              </button>
            </div>

            {/* Legend */}
            <div style={{ display: 'flex', gap: 16, marginTop: 10 }}>
              {[['#16a34a','BTS Asli'],['#3b82f6','Device Terdampak'],['#dc2626','Fake BTS']].map(([c,l]) => (
                <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: c, display: 'inline-block' }} />
                  {l}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ALERT PANEL */}
        <div className="alert-col" style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <CardHeader title="Alert Terbaru" icon={AlertTriangle} action={<CardAction onClick={() => navigate('/notifikasi')}>Lihat semua</CardAction>} />
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {alertList.length > 0 ? alertList.map((a, i) => {
              const timeStr = new Date(a.predicted_at || a.created_at).toLocaleString('id-ID', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })
              return (
                <AlertRow 
                  key={a.id || i} 
                  level={'crit'} 
                  title={`Fake BTS — Cell ${a.cell_id || 'Unknown'}`} 
                  desc={`RSRP: ${a.rsrp != null ? a.rsrp : '-'} dBm | RSRQ: ${a.rsrq != null ? a.rsrq : '-'} dB | SINR: ${a.sinr != null ? a.sinr : '-'} dB`} 
                  time={timeStr} 
                  isNew={a.isNew || false} 
                  count={a.count}
                />
              )
            }) : (
              <div style={{ padding: '20px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>Belum ada alert terbaru.</div>
            )}
          </div>
        </div>
      </div>

      {/* IMSI Table */}
      <div className="dash-grid-bot">
        <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
          <CardHeader title="Android ID Device Tracker" icon={Smartphone} action={<CardAction onClick={() => navigate('/live')}>Live View →</CardAction>} />
          <div style={{ overflowX: 'auto' }}>
            <IMSITable rows={imsiList} />
          </div>
        </div>
      </div>

      {/* Modal List Target BTS */}
      {activeListType && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(15, 23, 42, 0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, animation: 'fadeIn 0.2s forwards' }} onClick={() => setActiveListType(null)}>
          <div style={{ background: 'var(--white)', padding: 24, borderRadius: 12, width: '90%', maxWidth: 400, maxHeight: '75vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)', animation: 'modalIn 0.2s cubic-bezier(0.16, 1, 0.3, 1)' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 36, height: 36, borderRadius: '50%', background: activeListType === 'fake_bts' ? 'var(--red-light)' : activeListType === 'total' ? 'var(--green-light)' : 'var(--accent2-light)', color: activeListType === 'fake_bts' ? 'var(--red)' : activeListType === 'total' ? 'var(--green)' : 'var(--accent2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {activeListType === 'fake_bts' ? <AlertTriangle size={18} /> : activeListType === 'total' ? <Radio size={18} /> : <Smartphone size={18} />}
                </div>
                <h3 style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
                  Daftar {activeListType === 'fake_bts' ? 'Fake BTS' : activeListType === 'total' ? 'BTS Aktif' : 'Device Terpengaruh'}
                </h3>
              </div>
              <button onClick={() => setActiveListType(null)} style={{ background: 'none', border: 'none', fontSize: 24, cursor: 'pointer', color: 'var(--text-muted)', lineHeight: 1 }}>&times;</button>
            </div>
            
            <div style={{ overflowY: 'auto', flex: 1, paddingRight: 4 }} className="custom-table-scroll">
              {activeListType === 'devices' ? (
                // Tampilan untuk daftar Device Terdampak
                affectedDevicesList.length > 0 ? (
                  affectedDevicesList.map((device, idx) => (
                    <div key={device.id || idx}
                         onClick={() => {
                           setActiveListType(null)
                           const targetLat = device.user_lat || device.enb_lat
                           const targetLon = device.user_lon || device.enb_lon
                           if (mapInstance && targetLat && targetLon) {
                             if (mapFilter !== 'all' && mapFilter !== 'fake_bts') setMapFilter('all')
                             mapInstance.closePopup()
                             setSelectedBTS(device)
                             mapInstance.flyTo([targetLat, targetLon], 16, { duration: 1.5 })
                             mapInstance.once('moveend', () => {
                               const targetMarkerId = (device.user_lat && device.user_lon) ? `device-${device.imsi}` : device.id
                               const targetMarker = markerRefs.current[targetMarkerId]
                               if (targetMarker) targetMarker.openPopup()
                             })
                           }
                         }}
                         style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', border: '1px solid var(--border)', borderRadius: 8, marginBottom: 8, cursor: 'pointer', transition: 'all 0.2s', background: 'var(--bg)' }}
                         onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--blue)'; e.currentTarget.style.background = 'var(--white)' }}
                         onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.background = 'var(--bg)' }}>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>Android ID: {device.imsi || 'Unknown'}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4 }}>Operator: {device.operator || 'Unknown'}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>Terdeteksi di Cell: <strong style={{color: 'var(--red)'}}>{device.cell_id}</strong></div>
                      </div>
                      <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--accent2)', display: 'flex', alignItems: 'center', gap: 4, background: 'var(--accent2-light)', padding: '6px 10px', borderRadius: 6 }}>
                        <MapPin size={12} /> Fly to Map
                      </div>
                    </div>
                  ))
                ) : (
                  <div style={{ textAlign: 'center', padding: '30px 20px', color: 'var(--text-muted)', fontSize: 13 }}>
                    Tidak ada device terdampak yang tercatat saat ini.
                  </div>
                )
              ) : (
                // Tampilan untuk daftar BTS (Total & Fake)
                btsList.filter(b => activeListType === 'total' ? true : b.label === 'Fake BTS').length > 0 ? (
                  btsList.filter(b => activeListType === 'total' ? true : b.label === 'Fake BTS').map((bts, idx) => (
                    <div key={bts.id || idx}
                         onClick={() => {
                           setActiveListType(null)
                           if (mapInstance && bts.enb_lat && bts.enb_lon) {
                             if (mapFilter !== 'all' && mapFilter !== bts.status) setMapFilter('all')
                             mapInstance.closePopup()
                             setSelectedBTS(bts)
                             mapInstance.flyTo([bts.enb_lat, bts.enb_lon], 16, { duration: 1.5 })
                             mapInstance.once('moveend', () => {
                               const targetMarker = markerRefs.current[bts.id]
                               if (targetMarker) targetMarker.openPopup()
                             })
                           }
                         }}
                         style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', border: '1px solid var(--border)', borderRadius: 8, marginBottom: 8, cursor: 'pointer', transition: 'all 0.2s', background: 'var(--bg)' }}
                         onMouseEnter={e => { e.currentTarget.style.borderColor = bts.label === 'Fake BTS' ? 'var(--red)' : 'var(--border)'; e.currentTarget.style.background = 'var(--white)' }}
                         onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.background = 'var(--bg)' }}>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>Cell ID: {bts.cell_id || 'Unknown'}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4 }}>Loc: {bts.enb_lat?.toFixed(5)}, {bts.enb_lon?.toFixed(5)}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>Label: <strong style={{color: bts.label === 'Fake BTS' ? 'var(--red)' : 'var(--green)'}}>{bts.label}</strong></div>
                      </div>
                      <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--accent2)', display: 'flex', alignItems: 'center', gap: 4, background: 'var(--accent2-light)', padding: '6px 10px', borderRadius: 6 }}>
                        <MapPin size={12} /> Fly to Map
                      </div>
                    </div>
                  ))
                ) : (
                  <div style={{ textAlign: 'center', padding: '30px 20px', color: 'var(--text-muted)', fontSize: 13 }}>
                    Tidak ada data yang tersedia saat ini.
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function AlertRow({ level, title, desc, time, isNew, count }) {
  const colors = { crit: { bg: 'var(--red-light)', color: 'var(--red)' }, warn: { bg: 'var(--amber-light)', color: 'var(--amber)' }, info: { bg: 'var(--accent2-light)', color: 'var(--accent2)' } }
  const c = colors[level]
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '11px 16px', borderBottom: '1px solid var(--border)', cursor: 'pointer' }}
      onMouseEnter={e => e.currentTarget.style.background = 'var(--bg)'}
      onMouseLeave={e => e.currentTarget.style.background = ''}>
      {isNew
        ? <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--red)', flexShrink: 0, marginTop: 5 }} />
        : <span style={{ width: 6, flexShrink: 0 }} />
      }
      <div style={{ width: 26, height: 26, borderRadius: 7, background: c.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1 }}>
        <AlertTriangle size={13} style={{ color: c.color }} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
          <div style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text-primary)' }}>{title}</div>
          {count > 1 && <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--red)', background: 'var(--red-light)', padding: '2px 6px', borderRadius: 10 }}>{count}x</span>}
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>{desc}</div>
      </div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', flexShrink: 0, fontFamily: 'DM Mono, monospace', marginTop: 2 }}>{time}</div>
    </div>
  )
}

function IMSITable({ rows }) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
      <thead>
        <tr>{['Android ID','Operator','BTS (Cell ID)','RSRP (dBm)','RSRQ (dB)','Status'].map(h => (
          <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', letterSpacing: 0.4, background: 'var(--bg)', borderBottom: '1px solid var(--border)' }}>{h}</th>
        ))}</tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const isFake = r.label === 'Fake BTS'
          const badgeColor = isFake ? 'red' : 'green'
          const badgeLabel = isFake ? 'Fake BTS' : 'Normal'
          return (
            <tr key={r.id || i} onMouseEnter={e => e.currentTarget.style.background='var(--bg)'} onMouseLeave={e => e.currentTarget.style.background=''}>
              <td style={{ padding: '10px 14px', fontFamily: 'DM Mono, monospace', fontSize: 11.5, color: 'var(--text-primary)', borderBottom: '1px solid var(--border)' }}>{r.imsi || '-'}</td>
              <td style={{ padding: '10px 14px', fontSize: 12.5, color: 'var(--text-secondary)', borderBottom: '1px solid var(--border)' }}>{r.operator || '-'}</td>
              <td style={{ padding: '10px 35px', fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)', borderBottom: '1px solid var(--border)' }}>{r.cell_id || '-'}</td>
              <td style={{ padding: '10px 30px', fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)', borderBottom: '1px solid var(--border)' }}>{r.rsrp != null ? `${r.rsrp}` : '-'}</td>
              <td style={{ padding: '10px 30px', fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)', borderBottom: '1px solid var(--border)' }}>{r.rsrq != null ? `${r.rsrq}` : '-'}</td>
              <td style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)' }}><Badge color={badgeColor}>{badgeLabel}</Badge></td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function EdgePointers({ mapInstance, btsList, mapFilter, markerRefs, onSelectBTS }) {
  const [pointers, setPointers] = useState([])

  useEffect(() => {
    if (!mapInstance) return
    let animationFrame
    const checkOffScreen = () => {
      if (animationFrame) cancelAnimationFrame(animationFrame)
      animationFrame = requestAnimationFrame(() => {
        const bounds = mapInstance.getBounds()
        const currentList = mapFilter === 'all' ? btsList : btsList.filter(b => b.status === mapFilter)
        const offScreen = currentList.filter(bts => {
          if (bts.label !== 'Fake BTS' || !bts.enb_lat || !bts.enb_lon) return false
          return !bounds.contains([bts.enb_lat, bts.enb_lon])
        })
        if (offScreen.length > 0) {
          const padding = 28
          const size = mapInstance.getSize()
          if (size.x === 0 || size.y === 0) return
          const cx = size.x / 2; const cy = size.y / 2
          const newPointers = offScreen.map(bts => {
            const pt = mapInstance.latLngToContainerPoint([bts.enb_lat, bts.enb_lon])
            const dx = pt.x - cx; const dy = pt.y - cy
            const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI
            let tX = 1, tY = 1
            if (dx > 0) tX = (size.x - padding - cx) / dx; else if (dx < 0) tX = (padding - cx) / dx
            if (dy > 0) tY = (size.y - padding - cy) / dy; else if (dy < 0) tY = (padding - cy) / dy
            return { bts, x: cx + Math.min(tX, tY) * dx, y: cy + Math.min(tX, tY) * dy, angleDeg }
          })
          setPointers(newPointers)
        } else {
          setPointers([])
        }
      })
    }
    checkOffScreen()
    mapInstance.on('move', checkOffScreen)
    mapInstance.on('zoom', checkOffScreen)
    mapInstance.on('moveend', checkOffScreen)
    return () => {
      if (animationFrame) cancelAnimationFrame(animationFrame)
      mapInstance.off('move', checkOffScreen)
      mapInstance.off('zoom', checkOffScreen)
      mapInstance.off('moveend', checkOffScreen)
    }
  }, [mapInstance, btsList, mapFilter])

  return (
    <>
      {pointers.map((ptr, idx) => (
        <button
          key={ptr.bts.id || idx}
          onClick={(e) => {
            e.stopPropagation()
            mapInstance.closePopup()
            if (onSelectBTS) onSelectBTS(ptr.bts)
            mapInstance.flyTo([ptr.bts.enb_lat, ptr.bts.enb_lon], 15, { duration: 1.5 })
            mapInstance.once('moveend', () => {
              const targetMarker = markerRefs.current[ptr.bts.id]
              if (targetMarker) targetMarker.openPopup()
            })
          }}
          style={{ position: 'absolute', left: ptr.x, top: ptr.y, transform: 'translate(-50%, -50%)', zIndex: 900, width: 34, height: 34, borderRadius: '50%', background: 'var(--red)', color: '#fff', border: '2px solid #fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: `0 4px 10px rgba(220,38,38,0.4)`, transition: 'background 0.2s' }}
          onMouseEnter={e => e.currentTarget.style.background = '#b91c1c'}
          onMouseLeave={e => e.currentTarget.style.background = 'var(--red)'}
          title={`Fake BTS di luar layar`}
        >
          <div style={{ transform: `rotate(${ptr.angleDeg + 90}deg)`, display: 'flex' }}><ArrowUp size={16} strokeWidth={3} /></div>
        </button>
      ))}
    </>
  )
}
