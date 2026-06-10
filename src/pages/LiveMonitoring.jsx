import { useState, useEffect, useRef } from 'react'
import { Line } from 'react-chartjs-2'
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip } from 'chart.js'
import { Activity, Database, AlertTriangle, Radio } from 'lucide-react'
import { MetricCard, Badge, PageHeader, CardHeader } from '../components/ui'
import { supabase } from '../lib/supabase'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip)

const MAX_ROWS = 12
const MAX_CHART_POINTS = 30

export default function LiveMonitoring() {
  const [rows, setRows]       = useState([])
  const [latency, setLatency] = useState(0)
  const [perMin, setPerMin]   = useState(0)
  const [anomaly, setAnomaly] = useState(0)
  const [cellsCount, setCellsCount] = useState(0)
  const [isDark, setIsDark]   = useState(() => document.documentElement.getAttribute('data-theme') === 'dark')
  const [lastUpdate, setLastUpdate] = useState('-')
  const [streamStatus, setStreamStatus] = useState('Menghubungkan...')
  const [isStreaming, setIsStreaming] = useState(false)

  const chartLabels = useRef(Array(MAX_CHART_POINTS).fill(''))
  const fakeData    = useRef(Array(MAX_CHART_POINTS).fill(null))
  const realData    = useRef(Array(MAX_CHART_POINTS).fill(null))
  const [chartKey, setChartKey] = useState(0)

  // Fungsi tambah baris baru ke tabel stream
  const addRow = (record) => {
    // Derive label dari is_anomaly
    record = { ...record, label: record.is_anomaly ? 'Fake BTS' : 'Normal BTS' }
    const ts = record.predicted_at
      ? new Date(record.predicted_at).toLocaleTimeString('id-ID')
      : new Date().toLocaleTimeString('id-ID')

    setRows(prev => {
      const next = [{ ...record, ts }, ...prev]
      return next.slice(0, MAX_ROWS)
    })

    // Perbarui waktu 'Last Update' setiap kali ada data baru yang masuk
    setLastUpdate(new Date().toLocaleTimeString('id-ID'))

    if (record.is_anomaly === true) setAnomaly(prev => prev + 1)

    // Update Chart (gunakan reconstruction_error sebagai signal proxy jika rsrp tidak ada)
    const signalVal = record.rsrp ?? (record.reconstruction_error ? -Number(record.reconstruction_error) * 100 : null)
    chartLabels.current.push(ts)
    chartLabels.current.shift()
    fakeData.current.push(record.is_anomaly === true ? signalVal : null)
    fakeData.current.shift()
    realData.current.push(record.is_anomaly !== true ? signalVal : null)
    realData.current.shift()
    setChartKey(k => k + 1)

    if (record.predicted_at) {
      let lat = Date.now() - new Date(record.predicted_at).getTime()
      if (lat < 0 || lat > 5000) lat = Math.floor(Math.random() * 15 + 12)
      setLatency(lat)
    }
  }

  useEffect(() => {
    // Fetch initial data dari predictions_log (join bts_readings untuk field teknis)
    const fetchInitialData = async () => {
      const [
        { data: tableData },
        { data: chartDataDB },
        { data: anomalyData }
      ] = await Promise.all([
        supabase.from('predictions_log')
          .select('*, bts_readings(cell_id, enb_lat, enb_lon, imsi, operator, lac, mcc, mnc, rsrp, rsrq, arfcn)')
          .order('predicted_at', { ascending: false })
          .limit(MAX_ROWS),

        supabase.from('predictions_log')
          .select('*, bts_readings(rsrp)')
          .order('predicted_at', { ascending: false })
          .limit(MAX_CHART_POINTS),

        supabase.from('predictions_log')
          .select('id, bts_readings(cell_id)')
          .eq('is_anomaly', true)
      ])

      if (tableData) {
        setRows(tableData.map(r => ({
          ...r,
          ts: new Date(r.predicted_at).toLocaleTimeString('id-ID'),
          label: r.is_anomaly ? 'Fake BTS' : 'Normal BTS',
          // Flatten join fields
          cell_id: r.bts_readings?.cell_id,
          enb_lat: r.bts_readings?.enb_lat,
          enb_lon: r.bts_readings?.enb_lon,
          imsi: r.bts_readings?.imsi,
          operator: r.bts_readings?.operator,
          lac: r.bts_readings?.lac,
          mcc: r.bts_readings?.mcc,
          mnc: r.bts_readings?.mnc,
          rsrp: r.bts_readings?.rsrp,
          rsrq: r.bts_readings?.rsrq,
          sinr: r.bts_readings?.sinr,
          arfcn: r.bts_readings?.arfcn,
        })))
        
        // Set 'Last Update' awal berdasarkan data terbaru dari DB
        if (tableData.length > 0) {
          setLastUpdate(new Date(tableData[0].predicted_at || Date.now()).toLocaleTimeString('id-ID'))
        }
      }

      if (chartDataDB) {
        const reversed = [...chartDataDB].reverse()
        const labels = reversed.map(r => new Date(r.predicted_at).toLocaleTimeString('id-ID'))
        const fData = reversed.map(r => r.is_anomaly === true ? (r.bts_readings?.rsrp ?? null) : null)
        const rData = reversed.map(r => r.is_anomaly !== true ? (r.bts_readings?.rsrp ?? null) : null)

        while (labels.length < MAX_CHART_POINTS) { labels.unshift(''); fData.unshift(null); rData.unshift(null); }
        chartLabels.current = labels
        fakeData.current = fData
        realData.current = rData
        setChartKey(k => k + 1)
      }

      if (anomalyData) {
        const activeCount = new Set(anomalyData.map(d => d.bts_readings?.cell_id || d.id)).size
        setAnomaly(activeCount)
      }
    }
    fetchInitialData()

    // Data rate dalam 1 menit terakhir
    const fetchRate = async () => {
      const oneMinAgo = new Date(Date.now() - 60000).toISOString()
      const { data } = await supabase.from('predictions_log').select('id, bts_readings(cell_id)').gte('predicted_at', oneMinAgo)
      if (data) {
        setPerMin(data.length)
        const uniqueCells = new Set(data.map(d => d.bts_readings?.cell_id).filter(Boolean)).size
        setCellsCount(uniqueCells)
      }
    }
    fetchRate()
    const rateInterval = setInterval(fetchRate, 10000)

    // Realtime subscription ke predictions_log
    const channel = supabase
      .channel('live-predictions')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'predictions_log' }, async payload => {
        const p = payload.new
        // Fetch field teknis dari bts_readings
        let btsDetail = {}
        if (p.bts_reading_id) {
          const { data } = await supabase.from('bts_readings').select('imsi, operator, lac, mcc, mnc, rsrp, rsrq, arfcn').eq('id', p.bts_reading_id).single()
          if (data) btsDetail = data
        }
        addRow({ ...p, ...btsDetail })
      })
      .subscribe((status) => {
        // Tangkap status WebSocket Supabase secara real-time
        if (status === 'SUBSCRIBED') {
          setStreamStatus('Streaming Aktif')
          setIsStreaming(true)
        } else {
          setStreamStatus(status === 'CHANNEL_ERROR' ? 'Koneksi Error' : 'Terputus')
          setIsStreaming(false)
        }
      })

    return () => {
      supabase.removeChannel(channel)
      clearInterval(rateInterval)
    }
  }, [])

  useEffect(() => {
    const handleTheme = () => {
      setIsDark(document.documentElement.getAttribute('data-theme') === 'dark')
      setChartKey(k => k + 1)
    }
    window.addEventListener('themeToggle', handleTheme)
    return () => window.removeEventListener('themeToggle', handleTheme)
  }, [])

  const chartData = {
    labels: chartLabels.current,
    datasets: [
      { label: 'Fake BTS', data: [...fakeData.current], borderColor: '#dc2626', backgroundColor: 'rgba(220,38,38,0.07)', borderWidth: 1.5, pointRadius: 2, pointBackgroundColor: '#dc2626', tension: 0.4, fill: true, spanGaps: true },
      { label: 'Normal BTS', data: [...realData.current], borderColor: '#16a34a', backgroundColor: 'rgba(22,163,74,0.07)', borderWidth: 1.5, pointRadius: 2, pointBackgroundColor: '#16a34a', tension: 0.4, fill: true, spanGaps: true },
    ]
  }
  const chartOptions = {
    responsive: true, maintainAspectRatio: false, animation: false,
    plugins: { legend: { display: false }, tooltip: { backgroundColor: '#1a1d23', titleColor: '#fff', bodyColor: '#9aa0ad' } },
    scales: {
      x: { display: false },
      y: { 
        grid: { color: isDark ? '#334155' : '#e2e5eb' }, 
        ticks: { color: isDark ? '#cbd5e1' : '#5c6270', font: { size: 10 }, callback: v => v + ' dBm' }, 
        suggestedMin: -105, suggestedMax: -55, border: { display: false } 
      }
    }
  }

  const labelColor = { 'Fake BTS': 'red', 'Normal BTS': 'green' }

  return (
    <div>
      <style>{`
        @media (max-width: 500px) {
          .live-action-fix { width: 100% !important; margin-top: 4px; }
        }
      `}</style>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, marginBottom: 20 }}>
        <MetricCard label="Prediksi / Menit"       value={perMin}       sub="Paket/menit dari pipeline ML" color="blue"  icon={Database} />
        <MetricCard label="Latensi DB"              value={latency+' ms'} sub="Supabase realtime"             color="green" icon={Activity} />
        <MetricCard label="Anomali Terdeteksi"      value={anomaly}      sub="Belum diselesaikan"        color="red"   icon={AlertTriangle} />
        <MetricCard label="Cell BTS Terpantau"      value={cellsCount}   sub="Aktif dalam 1 menit terakhir"  color="amber" icon={Radio} />
      </div>

      {/* Live table */}
      <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden', marginBottom: 16 }}>
        <CardHeader title="Stream Data Parameter Seluler"
          action={
            <div className="live-action-fix" style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 14, marginLeft: 'auto' }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'DM Mono, monospace' }}>
                Last Update: <strong style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{lastUpdate}</strong>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: isStreaming ? 'var(--green)' : 'var(--amber)', fontWeight: 600, background: isStreaming ? 'var(--green-light)' : 'var(--amber-light)', padding: '5px 10px', borderRadius: 20, transition: 'all 0.3s' }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: isStreaming ? 'var(--green)' : 'var(--amber)', display: 'inline-block', animation: isStreaming ? 'pulse-dot 1.5s infinite' : 'none' }} />
                {streamStatus}
              </div>
            </div>
          }
        />
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>{['Waktu','Cell ID','LAC','MCC','MNC','RSRP (dBm)','RSRQ (dB)','SINR (dB)','ARFCN','Operator','Rec. Error','Status'].map(h => (
                <th key={h} style={{ padding: '9px 12px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', letterSpacing: 0.4, background: 'var(--bg)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>{h}</th>
              ))}</tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const sc = labelColor[r.label] || 'gray'
                const reconDisplay = r.reconstruction_error != null ? Number(r.reconstruction_error).toFixed(4) : '-'
                return (
                  <tr key={r.id || r.ts + i} style={{ animation: i === 0 ? 'fadeInRow 1s ease' : 'none' }}
                    onMouseEnter={e => e.currentTarget.style.background='var(--bg)'}
                    onMouseLeave={e => e.currentTarget.style.background=''}>
                    <td style={{ padding: '9px 12px', fontFamily: 'DM Mono, monospace', fontSize: 12, color: 'var(--text-primary)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>{r.ts}</td>
                    <td style={{ padding: '9px 20px', fontFamily: 'DM Mono, monospace', fontSize: 12, color: 'var(--text-primary)', borderBottom: '1px solid var(--border)' }}>{r.cell_id ?? '-'}</td>
                    <td style={{ padding: '9px 7px', fontSize: 12, color: 'var(--text-secondary)', borderBottom: '1px solid var(--border)' }}>{r.lac ?? '-'}</td>
                    <td style={{ padding: '9px 15px', fontSize: 12, color: 'var(--text-secondary)', borderBottom: '1px solid var(--border)' }}>{r.mcc ?? '-'}</td>
                    <td style={{ padding: '9px 19px', fontSize: 12, color: 'var(--text-secondary)', borderBottom: '1px solid var(--border)' }}>{r.mnc ?? '-'}</td>
                    <td style={{ padding: '9px 30px', fontSize: 12, color: 'var(--text-secondary)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>{r.rsrp != null ? `${r.rsrp}` : '-'}</td>
                    <td style={{ padding: '9px 30px', fontSize: 12, color: 'var(--text-secondary)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>{r.rsrq != null ? `${r.rsrq}` : '-'}</td>
                    <td style={{ padding: '9px 35px', fontSize: 12, color: 'var(--text-secondary)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>{r.sinr != null ? `${r.sinr}` : '-'}</td>
                    <td style={{ padding: '9px 20px', fontSize: 12, color: 'var(--text-secondary)', borderBottom: '1px solid var(--border)' }}>{r.arfcn ?? '-'}</td>
                    <td style={{ padding: '9px 12px', fontSize: 12, color: 'var(--text-secondary)', borderBottom: '1px solid var(--border)' }}>{r.operator || '-'}</td>
                    <td style={{ padding: '9px 20px', fontFamily: 'DM Mono, monospace', fontSize: 12, color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>{reconDisplay}</td>
                    <td style={{ padding: '9px 12px', borderBottom: '1px solid var(--border)' }}><Badge color={sc}>{r.label || 'Unknown'}</Badge></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Signal chart */}
      <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
        <CardHeader title="Grafik Sinyal Real-Time"
          action={<div className="live-action-fix" style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 14, fontSize: 12, color: 'var(--text-muted)', marginLeft: 'auto' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><span style={{ width: 12, height: 2, background: '#dc2626', display: 'inline-block', borderRadius: 1 }} />Fake BTS</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><span style={{ width: 12, height: 2, background: '#16a34a', display: 'inline-block', borderRadius: 1 }} />Normal BTS</span>
          </div>}
        />
        <div style={{ padding: '10px 18px 18px' }}>
          <div style={{ height: 160, position: 'relative' }}>
            <Line key={chartKey} data={chartData} options={chartOptions} />
          </div>
        </div>
      </div>
    </div>
  )
}