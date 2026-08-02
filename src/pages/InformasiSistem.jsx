// src/pages/InformasiSistem.jsx
import { useEffect } from 'react' 
import { Info, ExternalLink, CheckCircle } from 'lucide-react'
import { Badge, PageHeader, CardHeader } from '../components/ui'
import { useAuth } from '../context/AuthContext'

const COMPONENTS = [
  { name: 'Web Dashboard',      teknologi: 'React.js, React Router DOM, Leaflet', fungsi: 'Menampilkan dashboard monitoring, peta, grafik, dan riwayat deteksi', status: 'green', statusLabel: 'Online' },
  { name: 'Backend API',        teknologi: 'FastAPI',                             fungsi: 'Memproses permintaan API dan menghubungkan website dengan database',  status: 'green', statusLabel: 'Online' },
  { name: 'Database',           teknologi: 'Supabase (PostgreSQL)',               fungsi: 'Menyimpan data pembacaan BTS dan hasil prediksi',                     status: 'green', statusLabel: 'Online' },
  { name: 'Machine Learning',   teknologi: 'Isolation Forest',                    fungsi: 'Melakukan deteksi anomali berdasarkan parameter jaringan seluler',    status: 'green', statusLabel: 'Online' },
  { name: 'Mobile Application', teknologi: 'Kotlin (Android)',                    fungsi: 'Mengumpulkan parameter jaringan dari perangkat Android',              status: 'amber', statusLabel: 'Connected' },
]

const FEATURES = [
  { title: 'Dashboard Monitoring', desc: 'Menampilkan ringkasan kondisi sistem, statistik deteksi, dan status jaringan secara real-time.' },
  { title: 'Live Monitoring', desc: 'Menampilkan data parameter jaringan seluler yang diterima dari Supabase secara real-time.' },
  { title: 'Detection History', desc: 'Menampilkan riwayat hasil deteksi beserta status Normal maupun Fake BTS.' },
  { title: 'Signal Analytics', desc: 'Menampilkan visualisasi parameter jaringan dan nilai anomaly score hasil prediksi Isolation Forest.' },
  { title: 'Interactive Map', desc: 'Menampilkan persebaran lokasi BTS normal dan indikasi Fake BTS pada peta interaktif.' },
  { title: 'Export Report', desc: 'Mengekspor riwayat hasil deteksi ke dalam format CSV untuk keperluan analisis lebih lanjut.' },
]

export default function InformasiSistem() {
  const { user } = useAuth()
  const userName = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Pengguna'

  return (
    <div>
      <style>{`
        .sys-grid { display: grid; grid-template-columns: 1fr; gap: 16px; margin-bottom: 16px; }
        @media (max-width: 900px) { .sys-grid { grid-template-columns: 1fr; } }
      `}</style>

      {/* Welcome + Links */}
      <div className="sys-grid">
        <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: '20px 22px' }}>
          <div style={{ fontSize: 18, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 8 }}>
            Selamat datang, {userName} 👋
          </div>
          <h2 style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>Deskripsi Sistem</h2>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.7, marginBottom: 14 }}>
            FBDS (Fake BTS Detection System) merupakan sistem deteksi indikasi Fake BTS yang memanfaatkan algoritma Isolation Forest untuk menganalisis parameter jaringan seluler secara real-time. Data jaringan dikumpulkan melalui aplikasi Mobile (Android), kemudian dikirim ke Supabase sebagai basis data, diproses oleh FastAPI menggunakan model Machine Learning, dan hasil deteksi ditampilkan melalui website monitoring untuk memudahkan operator dalam melakukan pemantauan.
          </p>
          <h2 style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 8 }}>Fitur Utama</h2>
          <ul style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {FEATURES.map(({ title, desc }) => (
              <li key={title} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 13, color: 'var(--text-secondary)' }}>
                <span style={{ flexShrink: 0, marginTop: 1 }}>✅</span>
                <span><strong>{title}</strong> — {desc}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Component status table */}
      <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
        <CardHeader title="Status Komponen Sistem" icon={Info} />
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                {['Komponen', 'Teknologi', 'Fungsi', 'Status'].map(h => (
                  <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', letterSpacing: 0.4, textTransform: 'uppercase', background: 'var(--bg)', borderBottom: '1px solid var(--border)' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COMPONENTS.map((c, i) => (
                <tr key={i}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--bg)'}
                  onMouseLeave={e => e.currentTarget.style.background = ''}>
                  <td style={{ padding: '12px 16px', fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', borderBottom: '1px solid var(--border)', verticalAlign: 'top' }}>{c.name}</td>
                  <td style={{ padding: '12px 16px', fontSize: 12.5, color: 'var(--text-secondary)', borderBottom: '1px solid var(--border)', verticalAlign: 'top' }}>{c.teknologi}</td>
                  <td style={{ padding: '12px 16px', fontSize: 12.5, color: 'var(--text-secondary)', borderBottom: '1px solid var(--border)', verticalAlign: 'top' }}>{c.fungsi}</td>
                  <td style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap', verticalAlign: 'top' }}>
                    <Badge color={c.status}>{c.statusLabel}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
