// src/pages/Notifikasi.jsx
import { useState, useEffect } from 'react'
import { Bell } from 'lucide-react'
import { PageHeader } from '../components/ui'
import { supabase } from '../lib/supabase'

// Pesan info sistem statis agar halaman tidak kosong melompong saat DB baru dibuat
const SYSTEM_INFO = [
  {
    id: 'sys-1',
    tag: 'INFO', tagColor: 'var(--accent2)', tagBg: 'var(--accent2-light)',
    date: new Date().toLocaleString('id-ID', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' }).replace(',', ' ·'),
    title: 'Sistem Deteksi FakeBTS Berhasil Diinisialisasi',
    body: 'Koneksi ke database Supabase dan ML Worker berjalan dengan normal. Sistem siap melakukan pemantauan 24/7 dan mencatat anomali sinyal seluler.',
  },
]

export default function Notifikasi() {
  const [notifs, setNotifs] = useState([])

  const formatDataToNotif = (r) => {
    const isResolved = r.incident_status === 'resolved'
    const isFake = r.status === 'fake_bts'

    let tag = 'INFO', tagColor = 'var(--accent2)', tagBg = 'var(--accent2-light)'
    let title = '', body = ''

    if (isResolved) {
      tag = 'SELESAI'; tagColor = 'var(--green)'; tagBg = 'var(--green-light)';
      title = `Ancaman Diselesaikan — Cell ${r.cell_id || 'Unknown'}`;
      body = `Tim lapangan telah menandai perangkat ilegal di koordinat ${r.latitude || '-'}, ${r.longitude || '-'} sebagai "Selesai". Area kembali aman.`;
    } else if (isFake) {
      tag = 'KRITIS'; tagColor = 'var(--red)'; tagBg = 'var(--red-light)';
      title = `Fake BTS Aktif Terdeteksi — Cell ${r.cell_id || 'Unknown'}`;
      body = `Sistem ML (Conf: ${r.confidence || 0}%) mendeteksi Fake BTS memancarkan sinyal ${r.signal_dbm || '-'} dBm. ${r.imsi ? 'Device IMSI '+r.imsi+' terdampak.' : ''} Harap segera tindak lanjuti!`;
    } else {
      tag = 'PERINGATAN'; tagColor = 'var(--amber)'; tagBg = 'var(--amber-light)';
      title = `BTS Suspect — Cell ${r.cell_id || 'Unknown'}`;
      body = `Anomali sinyal terdeteksi (${r.signal_dbm || '-'} dBm). Menunggu verifikasi lebih lanjut apakah ini Fake BTS atau sekadar kesalahan konfigurasi jaringan.`;
    }

    return {
      id: r.id, tag, tagColor, tagBg, title, body,
      date: new Date(r.created_at).toLocaleString('id-ID', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' }).replace(',', ' ·'),
    }
  }

  useEffect(() => {
    const fetchNotifs = async () => {
      const { data } = await supabase
        .from('bts_readings')
        .select('*')
        .in('status', ['fake_bts', 'suspect'])
        .order('created_at', { ascending: false })
        .limit(30)

      if (data) {
        const mapped = data.map(formatDataToNotif)
        setNotifs([...mapped, ...SYSTEM_INFO])
      } else {
        setNotifs(SYSTEM_INFO)
      }
    }
    fetchNotifs()

    const channel = supabase.channel('notifikasi-logs')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'bts_readings' }, payload => {
        if (['fake_bts', 'suspect'].includes(payload.new.status)) {
          setNotifs(prev => [formatDataToNotif(payload.new), ...prev])
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'bts_readings' }, payload => {
        setNotifs(prev => prev.map(n => n.id === payload.new.id ? formatDataToNotif(payload.new) : n))
      })
      .subscribe()

    return () => supabase.removeChannel(channel)
  }, [])

  return (
    <div>
      <PageHeader
        title="Notifikasi & Alert"
        sub="Pemberitahuan penting terkait sistem dan aktivitas deteksi Fake BTS."
      />
      {notifs.map((item, index) => (
        <div key={item.id}
          style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: '18px 20px', marginBottom: 12, cursor: 'pointer', transition: 'box-shadow 0.15s, border-color 0.15s', animation: 'fadeSlideUp 0.35s ease-out forwards', animationDelay: `${index * 0.04}s`, opacity: 0 }}
          onMouseEnter={e => { e.currentTarget.style.boxShadow = 'var(--shadow-sm)'; e.currentTarget.style.borderColor = 'var(--border2)' }}
          onMouseLeave={e => { e.currentTarget.style.boxShadow = ''; e.currentTarget.style.borderColor = 'var(--border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <span style={{ fontSize: 10.5, fontWeight: 700, padding: '3px 10px', borderRadius: 20, background: item.tagBg, color: item.tagColor }}>
              {item.tag}
            </span>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontFamily: 'DM Mono, monospace' }}>
              {item.date}
            </span>
          </div>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6 }}>
            {item.title}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
            {item.body}
          </div>
        </div>
      ))}
      <style>{`
        @keyframes fadeSlideUp {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  )
}
