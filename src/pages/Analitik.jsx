
import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Doughnut, Bar, Line } from 'react-chartjs-2'
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, ArcElement, PointElement, LineElement, Filler, Tooltip, Legend } from 'chart.js'
import { BarChart2 } from 'lucide-react'
import { ProgressBar, PageHeader, CardHeader } from '../components/ui'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, PointElement, LineElement, Filler, Tooltip, Legend)

// Fungsi pembantu format tanggal YYYY-MM-DD untuk pencocokan yang akurat
const formatDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

// --- KONFIGURASI METRIK MODEL ML ---
// Ganti nilai di bawah ini sesuai dengan hasil evaluasi model terbaru Anda.
const MODEL_METRICS = {
  accuracy:  { pct: 98, value: "95.2%" }, // Akurasi keseluruhan
  precision: { pct: 98, value: "96.7%" }, // Presisi: Dari semua yang diprediksi 'Fake', berapa yang benar 'Fake'
  recall:    { pct: 97, value: "97.0%" }, // Recall: Dari semua 'Fake' asli, berapa yang berhasil terdeteksi
  f1_score:  { pct: 97, value: "96.8%" }, // F1 Score: Rata-rata harmonik dari Precision dan Recall
  fpr:       { pct: 11,  value: "10.0%" },  // False Positive Rate: Persentase 'Normal' yang salah diprediksi 'Fake'
  fnr:       { pct: 3,  value: "3.0%" },  // False Negative Rate: Persentase 'Fake' yang gagal terdeteksi (dianggap 'Normal')
};

export default function Analitik() {
  const { user } = useAuth()
  const isAdmin = user?.user_metadata?.access_role === 'admin'

  // State untuk menyimpan data grafik
  const [pieData, setPieData] = useState({
    labels: ['Fake BTS', 'BTS Asli'],
    datasets: [{ data: [0, 0], backgroundColor: ['#dc2626','#16a34a'], borderWidth: 0, hoverOffset: 4 }]
  })
  
  const [barData, setBarData] = useState({
    labels: [],
    datasets: [
      { label:'Fake BTS', data:[], backgroundColor:'#dc2626', borderRadius:4 }
    ]
  })

  const [trendData, setTrendData] = useState({
    labels: [],
    datasets: [{ label:'Deteksi', data: [], borderColor:'#dc2626', backgroundColor:'rgba(220,38,38,0.08)', borderWidth:2, pointRadius:3, pointBackgroundColor:'#dc2626', tension:0.4, fill:true }]
  })
  const [chartKey, setChartKey] = useState(0)
  const [isDark, setIsDark] = useState(() => document.documentElement.getAttribute('data-theme') === 'dark')

  useEffect(() => {
    // Jangan fetch data jika bukan admin
    if (!isAdmin) return
    const fetchData = async () => {
      // 1. Fetch data total untuk Pie Chart
      const [
        { count: fakeCount },
        { count: normalCount }
      ] = await Promise.all([
        supabase.from('predictions_log').select('*', { count: 'exact', head: true }).eq('is_anomaly', true),
        supabase.from('predictions_log').select('*', { count: 'exact', head: true }).eq('is_anomaly', false)
      ])

      setPieData(prev => ({
        ...prev,
        datasets: [{ ...prev.datasets[0], data: [fakeCount || 0, normalCount || 0] }]
      }))

      // 2. Siapkan kerangka waktu (30 Hari & 7 Hari)
      const today = new Date()
      const last30Days = Array.from({ length: 30 }, (_, i) => {
        const d = new Date(today); d.setDate(d.getDate() - 29 + i)
        return { dateStr: formatDate(d), label: d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }), fakeCount: 0 }
      })
      const last7Days = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(today); d.setDate(d.getDate() - 6 + i)
        const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
        return { dateStr: formatDate(d), label: dayNames[d.getDay()], fakeCount: 0 }
      })

      // 3. Fetch data 30 hari ke belakang untuk Bar & Line chart
      const thirtyDaysAgo = new Date(today)
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
      
      const { data: logs } = await supabase
        .from('predictions_log')
        .select('predicted_at, is_anomaly')
        .gte('predicted_at', thirtyDaysAgo.toISOString())

      if (logs) {
        logs.forEach(row => {
          const rowDateStr = formatDate(new Date(row.predicted_at))
          
          // Isi array 30 Hari
          const idx30 = last30Days.findIndex(d => d.dateStr === rowDateStr)
          if (idx30 !== -1 && row.is_anomaly === true) last30Days[idx30].fakeCount++

          // Isi array 7 Hari
          const idx7 = last7Days.findIndex(d => d.dateStr === rowDateStr)
          if (idx7 !== -1 && row.is_anomaly === true) {
            last7Days[idx7].fakeCount++
          }
        })

        setTrendData(prev => ({
          ...prev,
          labels: last30Days.map(d => d.label),
          datasets: [{ ...prev.datasets[0], data: last30Days.map(d => d.fakeCount) }]
        }))

        setBarData(prev => ({
          ...prev,
          labels: last7Days.map(d => d.label),
          datasets: [{ ...prev.datasets[0], data: last7Days.map(d => d.fakeCount) }]
        }))
      }
    }

    fetchData()

    // 4. Dengarkan data baru agar grafik terupdate (Realtime)
    const channel = supabase.channel('analitik-predictions')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'predictions_log' }, payload => {
        fetchData() // Refresh chart jika ada data baru masuk
      })
      .subscribe()

    return () => supabase.removeChannel(channel)
  }, [isAdmin])

  // Render ulang grafik saat tema berubah agar Chart.js membaca warna CSS variable yang baru
  useEffect(() => {
    const handleTheme = () => {
      setIsDark(document.documentElement.getAttribute('data-theme') === 'dark')
      setChartKey(k => k + 1)
    }
    window.addEventListener('themeToggle', handleTheme)
    return () => window.removeEventListener('themeToggle', handleTheme)
  }, [])

  const textColor = isDark ? '#cbd5e1' : '#5c6270'
  const gridColor = isDark ? '#334155' : '#e2e5eb'

  const baseOpts = { 
    color: textColor, 
    responsive: true, 
    maintainAspectRatio: false, 
    layout: { padding: { top: 20 } }, // Mendorong chart ke bawah agar tidak mepet garis atas
    plugins: { legend: { position: 'bottom', labels: { color: textColor, font: { size: 11 }, padding: 17.5 } } } // Membuka jarak antara chart dan legend
  }
  const scaleOpts = { ...baseOpts, scales: { x: { grid: { display: false }, ticks: { color: textColor, font: { size: 11 } } }, y: { beginAtZero: true, grace: '10%', grid: { color: gridColor }, ticks: { color: textColor, font: { size: 11 }, precision: 0 } } } }

  if (!isAdmin) {
    return (
      <div>
        <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: '40px 20px', textAlign: 'center', marginTop: 16 }}>
          <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'var(--bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', fontSize: 20 }}>🔒</div>
          <h3 style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 8, marginTop: 0 }}>Akses Dibatasi</h3>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', margin: 0 }}>
            Halaman <strong>Analitik Sinyal</strong> hanya tersedia untuk akun dengan hak akses <strong>Administrator</strong>.
          </p>
        </div>
      </div>
    )
  }
  return (
    <div>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(280px, 1fr))', gap:16, marginBottom:16 }}>
        <div style={{ background:'var(--white)', border:'1px solid var(--border)', borderRadius:'var(--radius-lg)', overflow:'hidden' }}>
          <CardHeader title="Distribusi Deteksi" />
          <div style={{ padding:'10px 18px 18px' }}><div style={{ height:180, position:'relative' }}><Doughnut key={chartKey} data={pieData} options={baseOpts} /></div></div>
        </div>
        <div style={{ background:'var(--white)', border:'1px solid var(--border)', borderRadius:'var(--radius-lg)', overflow:'hidden' }}>
          <CardHeader title="Deteksi per Hari (7 Hari)" />
          <div style={{ padding:'10px 18px 18px' }}><div style={{ height:180, position:'relative' }}><Bar key={chartKey} data={barData} options={scaleOpts} /></div></div>
        </div>
        <div style={{ background:'var(--white)', border:'1px solid var(--border)', borderRadius:'var(--radius-lg)', overflow:'hidden' }}>
          <CardHeader title="Akurasi Model ML" />
          <div style={{ padding:'16px 18px' }}>
            <ProgressBar label="Accuracy"            pct={MODEL_METRICS.accuracy.pct}  color="green" valueLabel={MODEL_METRICS.accuracy.value} />
            <ProgressBar label="Precision"           pct={MODEL_METRICS.precision.pct} color="blue"  valueLabel={MODEL_METRICS.precision.value} />
            <ProgressBar label="Recall"              pct={MODEL_METRICS.recall.pct}    color="purple" valueLabel={MODEL_METRICS.recall.value} />
            <ProgressBar label="F1 Score"            pct={MODEL_METRICS.f1_score.pct}  color="amber" valueLabel={MODEL_METRICS.f1_score.value} />
            <ProgressBar label="False Positive Rate" pct={MODEL_METRICS.fpr.pct}       color="red"   valueLabel={MODEL_METRICS.fpr.value} />
            <ProgressBar label="False Negative Rate" pct={MODEL_METRICS.fnr.pct}       color="red"   valueLabel={MODEL_METRICS.fnr.value} />
          </div>
        </div>
      </div>

      <div style={{ background:'var(--white)', border:'1px solid var(--border)', borderRadius:'var(--radius-lg)', overflow:'hidden' }}>
        <CardHeader title="Tren Deteksi Fake BTS (30 Hari)" />
        <div style={{ padding:'10px 18px 18px' }}>
          <div style={{ height:260, position:'relative' }}>
            <Line key={chartKey} data={trendData} options={{ ...scaleOpts, plugins:{ legend:{ display:false } }, scales:{ x:{ grid:{ display:false }, ticks:{ color: textColor, font:{ size:10 }, maxRotation:45, maxTicksLimit:10 } }, y:{ beginAtZero: true, grace: '10%', grid:{ color: gridColor }, ticks:{ color: textColor, font:{ size:11 }, precision: 0 } } } }} />
          </div>
        </div>
      </div>
    </div>
  )
}