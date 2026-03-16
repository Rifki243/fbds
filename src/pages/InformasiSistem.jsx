// src/pages/InformasiSistem.jsx
import { useNavigate } from 'react-router-dom'
import { Info, ExternalLink, CheckCircle } from 'lucide-react'
import { Badge, PageHeader, CardHeader } from '../components/ui'
import { useAuth } from '../context/AuthContext'

const LINKS = [
  { label: 'Dokumentasi API Supabase',   href: 'https://supabase.com/docs' },
  { label: 'Panduan ML Model',           href: '#' },
  { label: 'Panduan Sensor Setup',       href: '#' },
  { label: 'FAQ Sistem Deteksi',         href: '#' },
  { label: 'Timeline & Changelog',       href: '#' },
]

const COMPONENTS = [
  { name: 'ML Detection Model',    version: 'v2.4.1', uptime: '99.8%', sync: 'Realtime',  status: 'green' },
  { name: 'Supabase Realtime',     version: '—',      uptime: '99.9%', sync: '00:00:08',  status: 'green' },
  { name: 'Sensor Jaringan (7/9)', version: '—',      uptime: '77.8%', sync: '00:00:05',  status: 'amber' },
  { name: 'Alert Engine',          version: 'v1.2.0', uptime: '100%',  sync: 'Realtime',  status: 'green' },
  { name: 'Export Service',        version: 'v1.0.3', uptime: '100%',  sync: 'On-demand', status: 'green' },
]

const statusLabel = { green: 'Online', amber: 'Partial', red: 'Offline' }

export default function InformasiSistem() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const userName = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Pengguna'

  return (
    <div>
      <PageHeader
        title="Informasi Sistem"
        sub="Status komponen dan tautan penting sistem FakeBTS Shield."
      />

      {/* Welcome + Links */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 16, marginBottom: 16 }}>
        <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: '20px 22px' }}>
          <div style={{ fontSize: 18, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 8 }}>
            Selamat datang, {userName} 👋
          </div>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.7, marginBottom: 14 }}>
            <strong>FakeBTS Shield</strong> adalah sistem deteksi Fake BTS berbasis Machine Learning
            yang memantau jaringan seluler secara real-time. Data dari sensor lapangan dikirim ke
            Supabase, kemudian diproses oleh model ML untuk menentukan apakah sebuah BTS tergolong
            Fake BTS, Suspect, atau Normal.
          </p>
          <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginBottom: 8, fontWeight: 500 }}>
            Fitur utama yang tersedia:
          </div>
          <ul style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {[
              ['Live Monitoring',   'data parameter seluler real-time dari Supabase'],
              ['Deteksi ML',        'model klasifikasi otomatis Fake BTS vs BTS asli'],
              ['Riwayat Deteksi',   'log lengkap semua kejadian terdeteksi'],
              ['Export Data',       'unduh laporan dalam format CSV & Excel'],
              ['Alert System',      'notifikasi real-time saat anomali terdeteksi'],
            ].map(([title, desc]) => (
              <li key={title} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, color: 'var(--text-secondary)' }}>
                <CheckCircle size={14} style={{ color: 'var(--green)', flexShrink: 0, marginTop: 2 }} />
                <span><strong>{title}</strong> — {desc}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Links card */}
        <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
          <CardHeader title="Tautan Penting" icon={Info} />
          <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {LINKS.map(link => (
              <a key={link.label} href={link.href} target="_blank" rel="noreferrer"
                style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '8px 6px', borderRadius: 6, color: 'var(--accent2)', fontSize: 13, transition: 'background 0.12s', textDecoration: 'none' }}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--accent2-light)'}
                onMouseLeave={e => e.currentTarget.style.background = ''}>
                <ExternalLink size={13} style={{ flexShrink: 0, opacity: 0.7 }} />
                {link.label}
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* Component status table */}
      <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
        <CardHeader title="Status Komponen Sistem" icon={Info} />
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                {['Komponen', 'Versi', 'Uptime', 'Last Sync', 'Status'].map(h => (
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
                  <td style={{ padding: '12px 16px', fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', borderBottom: '1px solid var(--border)' }}>{c.name}</td>
                  <td style={{ padding: '12px 16px', fontSize: 12.5, color: 'var(--text-secondary)', fontFamily: 'DM Mono, monospace', borderBottom: '1px solid var(--border)' }}>{c.version}</td>
                  <td style={{ padding: '12px 16px', fontSize: 12.5, color: 'var(--text-secondary)', borderBottom: '1px solid var(--border)' }}>{c.uptime}</td>
                  <td style={{ padding: '12px 16px', fontSize: 12.5, color: 'var(--text-secondary)', fontFamily: 'DM Mono, monospace', borderBottom: '1px solid var(--border)' }}>{c.sync}</td>
                  <td style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
                    <Badge color={c.status}>{statusLabel[c.status]}</Badge>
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
