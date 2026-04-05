// src/pages/RiwayatDeteksi.jsx
import { useState, useEffect, useRef } from 'react'
import { Check, ChevronDown, AlertTriangle } from 'lucide-react'
import { Badge, PageHeader, CardHeader } from '../components/ui'
import { supabase } from '../lib/supabase'

function ElegantSelect({ value, onChange, options }) {
  const [isOpen, setIsOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setIsOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const selectedLabel = options.find(o => o.value === value)?.label || ''

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-block' }}>
      <div
        onClick={() => setIsOpen(!isOpen)}
        style={{
          padding: '9px 40px 9px 16px',
          borderRadius: '8px',
          border: `1px solid ${isOpen ? 'var(--accent)' : 'var(--border2)'}`,
          background: 'var(--white)',
          fontSize: '12.5px',
          fontWeight: '500',
          color: 'var(--text-primary)',
          cursor: 'pointer',
          boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
          transition: 'all 0.15s ease',
          userSelect: 'none',
          minWidth: '140px'
        }}
        onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--accent)'}
        onMouseLeave={e => e.currentTarget.style.borderColor = isOpen ? 'var(--accent)' : 'var(--border2)'}
      >
        {selectedLabel}
      </div>
      <ChevronDown size={14} style={{ position: 'absolute', right: '14px', top: '50%', transform: `translateY(-50%) ${isOpen ? 'rotate(180deg)' : ''}`, transition: 'transform 0.2s', pointerEvents: 'none', color: 'var(--text-muted)' }} />
      {isOpen && (
        <div style={{ position: 'absolute', top: 'calc(100% + 6px)', left: 0, minWidth: '100%', background: 'var(--white)', border: '1px solid var(--border)', borderRadius: '8px', boxShadow: 'var(--shadow-md)', zIndex: 100, overflow: 'hidden', padding: '4px 0', animation: 'fadeIn 0.15s ease-out' }}>
          {options.map(o => (
            <div key={o.value} onClick={() => { onChange(o.value); setIsOpen(false) }}
              style={{ padding: '8px 16px', fontSize: '12.5px', fontWeight: value === o.value ? '600' : '500', color: value === o.value ? 'var(--accent)' : 'var(--text-secondary)', background: value === o.value ? 'var(--accent-light)' : 'transparent', cursor: 'pointer', transition: 'background 0.1s', whiteSpace: 'nowrap' }}
              onMouseEnter={e => { if (value !== o.value) e.currentTarget.style.background = 'var(--bg)' }}
              onMouseLeave={e => { if (value !== o.value) e.currentTarget.style.background = 'transparent' }}
            >
              {o.label}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const statusColor = { active:'red', investigating:'amber', resolved:'green' }
const statusLabel = { active:'Active', investigating:'Investigating', resolved:'Resolved' }

export default function RiwayatDeteksi() {
  const [logs, setLogs] = useState([])
  const [typeFilter, setTypeFilter] = useState('all')
  const [timeFilter, setTimeFilter] = useState('all')
  const [opFilter, setOpFilter]     = useState('all')
  const [resolveConfirm, setResolveConfirm] = useState(null) // Menyimpan ID data yang akan diselesaikan
  const [isClosing, setIsClosing]   = useState(false) // State untuk efek animasi keluar

  useEffect(() => {
    const fetchLogs = async () => { 
      const { data } = await supabase
        .from('bts_readings')
        .select('*')
        .in('status', ['fake_bts', 'suspect'])
        .order('created_at', { ascending: false })
        .limit(200) // Ambil 200 log terbaru agar tidak berat

      if (data) setLogs(data)
    }
    fetchLogs()

    // Dengarkan ancaman baru
    const channel = supabase.channel('riwayat-logs')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'bts_readings' }, payload => {
        if (['fake_bts', 'suspect'].includes(payload.new.status)) {
          setLogs(prev => [payload.new, ...prev])
        }
      })
      // Dengarkan jika ada data yang di-update (misal ditandai selesai)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'bts_readings' }, payload => {
        setLogs(prev => prev.map(log => log.id === payload.new.id ? payload.new : log))
      })
      .subscribe()

    return () => supabase.removeChannel(channel)
  }, [])

  // Fungsi untuk menutup modal dengan efek animasi perlahan
  const closeModal = () => {
    setIsClosing(true)
    setTimeout(() => {
      setResolveConfirm(null)
      setIsClosing(false)
    }, 200) // Waktu tunggu sesuai durasi animasi CSS (0.2 detik)
  }

  // Fungsi untuk menandai ancaman sebagai selesai
  const handleResolve = async () => {
    if (!resolveConfirm) return
    const id = resolveConfirm
    const targetLog = logs.find(l => l.id === id) // Ambil data ancaman untuk isi pesan Telegram
    closeModal() // Tutup modal dengan animasi

    // Optimistic UI update (ubah di layar seketika tanpa nunggu server)
    setLogs(prev => prev.map(log => log.id === id ? { ...log, incident_status: 'resolved' } : log))

    // Beritahu Layout.jsx (Sidebar) untuk langsung mengurangi angka detik ini juga
    window.dispatchEvent(new Event('threatResolved'))

    // Simpan history Selesai ini ke LocalStorage sebagai 'Jembatan' ke halaman Notifikasi
    if (targetLog) {
      const recentResolved = JSON.parse(localStorage.getItem('recentResolved') || '[]')
      recentResolved.unshift({ ...targetLog, incident_status: 'resolved', resolved_at: new Date().toISOString() })
      localStorage.setItem('recentResolved', JSON.stringify(recentResolved.slice(0, 10))) // Simpan 10 terbaru
    }

    // Update data di Supabase
    const { error } = await supabase
      .from('bts_readings')
      .update({ incident_status: 'resolved' })
      .eq('id', id)

    if (error) {
      alert('Gagal mengupdate status: ' + error.message)
    } else if (targetLog) {
      // JIKA BERHASIL: Kirim Notifikasi Penanganan ke Telegram
      const TELEGRAM_TOKEN = "TOKEN_DARI_BOTFATHER" // Masukkan Token Bot Anda di sini
      const TELEGRAM_CHAT_ID = "-100123456789"      // Masukkan ID Grup Anda di sini
      
      const pesan = `✅ *ANCAMAN TELAH DISELESAIKAN* ✅\n\n📍 *Cell ID:* \`${targetLog.cell_id || 'Unknown'}\`\n👮 *Tindakan:* Perangkat ilegal di koordinat ${targetLog.latitude || '-'}, ${targetLog.longitude || '-'} telah ditangani. Sistem kembali aman.`
      
      fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text: pesan, parse_mode: 'Markdown' })
      }).catch(err => console.error('Gagal kirim Telegram:', err))
    }
  }

  // --- LOGIKA FILTER ---
  let filtered = logs

  // 1. Filter Tipe (Fake BTS / Suspect)
  if (typeFilter !== 'all') {
    filtered = filtered.filter(r => r.status === typeFilter)
  }
  
  // 2. Filter Waktu (7 Hari, 30 Hari)
  if (timeFilter !== 'all') {
    const days = parseInt(timeFilter, 10)
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - days)
    filtered = filtered.filter(r => new Date(r.created_at) >= cutoff)
  }

  // 3. Filter Operator
  if (opFilter !== 'all') {
    filtered = filtered.filter(r => (r.operator || '').toLowerCase().includes(opFilter.toLowerCase()))
  }

  return (
    <div>
      <PageHeader title="Riwayat Deteksi" sub="Log seluruh kejadian Fake BTS yang telah terdeteksi oleh sistem ML." />
      <div style={{ display:'flex', gap:10, marginBottom:16, flexWrap:'wrap' }}>
        <ElegantSelect value={typeFilter} onChange={setTypeFilter} options={[{value:'all',label:'Semua Tipe'},{value:'fake_bts',label:'Fake BTS'},{value:'suspect',label:'Suspect'}]} />
        <ElegantSelect value={timeFilter} onChange={setTimeFilter} options={[{value:'7',label:'7 Hari Terakhir'},{value:'30',label:'30 Hari'},{value:'all',label:'Semua Waktu'}]} />
        <ElegantSelect value={opFilter} onChange={setOpFilter} options={[
          {value:'all',label:'Semua Operator'},
          {value:'telkomsel',label:'Telkomsel'},
          {value:'indosat',label:'Indosat'},
          {value:'xl',label:'XL Axiata'},
          {value:'smartfren',label:'Smartfren'}
        ]} />
      </div>
      <div style={{ background:'var(--white)', border:'1px solid var(--border)', borderRadius:'var(--radius-lg)', overflow:'hidden' }}>
        <div style={{ overflowX:'auto', maxHeight: '65vh', overflowY: 'auto' }}>
          <table style={{ width:'100%', borderCollapse:'collapse' }}>
            <thead><tr>{['ID Kejadian','Tanggal & Waktu','Tipe','Lokasi (Lat, Lng)','Cell ID','LAC','Operator','IMSI Terdampak','ML Conf.','Status', 'Aksi'].map(h=>(
              <th key={h} style={{ position: 'sticky', top: 0, zIndex: 10, padding:'10px 14px', textAlign:'left', fontSize:11, fontWeight:600, color:'var(--text-muted)', letterSpacing:0.4, textTransform:'uppercase', background:'var(--bg)', borderBottom:'1px solid var(--border)', whiteSpace:'nowrap' }}>{h}</th>
            ))}</tr></thead>
            <tbody>
              {filtered.length > 0 ? filtered.map((r, index) => {
                const isFake = r.status === 'fake_bts'
                
                // [PERBAIKAN] Dibungkus String() agar tidak error jika id berupa angka
                const safeId  = r.id ? String(r.id) : String(index)
                const shortId = `EVT-${safeId.split('-')[0].toUpperCase()}`
                const dateStr = r.created_at ? new Date(r.created_at).toLocaleString('id-ID', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' }) : '-'
                const locStr  = r.latitude && r.longitude ? `${Number(r.latitude).toFixed(4)}, ${Number(r.longitude).toFixed(4)}` : '-'
                // Ambil status dari database, jika belum diset, gunakan default (active/investigating)
                const evStatus = r.incident_status || (isFake ? 'active' : 'investigating')

                return (
                  <tr key={r.id || index} onMouseEnter={e=>e.currentTarget.style.background='var(--bg)'} onMouseLeave={e=>e.currentTarget.style.background=''}>
                    <td style={{ padding:'11px 14px', fontFamily:'DM Mono,monospace', fontSize:11.5, color:'var(--text-primary)', borderBottom:'1px solid var(--border)' }}>{shortId}</td>
                    <td style={{ padding:'11px 14px', fontSize:12.5, color:'var(--text-secondary)', borderBottom:'1px solid var(--border)', whiteSpace:'nowrap' }}>{dateStr}</td>
                    <td style={{ padding:'11px 14px', borderBottom:'1px solid var(--border)' }}><Badge color={isFake ? 'red' : 'amber'}>{isFake ? 'Fake BTS' : 'Suspect'}</Badge></td>
                    <td style={{ padding:'11px 14px', fontSize:12.5, color:'var(--text-secondary)', borderBottom:'1px solid var(--border)', whiteSpace:'nowrap' }}>{locStr}</td>
                    <td style={{ padding:'11px 14px', fontFamily:'DM Mono,monospace', fontSize:11.5, color:'var(--text-primary)', borderBottom:'1px solid var(--border)' }}>{r.cell_id || '-'}</td>
                    <td style={{ padding:'11px 14px', fontSize:12.5, color:'var(--text-secondary)', borderBottom:'1px solid var(--border)' }}>{r.lac || '-'}</td>
                    <td style={{ padding:'11px 14px', fontSize:12.5, color:'var(--text-secondary)', borderBottom:'1px solid var(--border)' }}>{r.operator || '-'}</td>
                    <td style={{ padding:'11px 14px', fontFamily:'DM Mono,monospace', fontSize:12.5, color:'var(--text-secondary)', borderBottom:'1px solid var(--border)' }}>{r.imsi || '-'}</td>
                    <td style={{ padding:'11px 14px', fontSize:12.5, fontWeight:600, color:r.confidence>=90?'var(--green)':'var(--amber)', borderBottom:'1px solid var(--border)' }}>{r.confidence ? `${Number(r.confidence).toFixed(1)}%` : '-'}</td>
                    <td style={{ padding:'11px 14px', borderBottom:'1px solid var(--border)' }}><Badge color={statusColor[evStatus]}>{statusLabel[evStatus]}</Badge></td>
                    <td style={{ padding:'11px 14px', borderBottom:'1px solid var(--border)' }}>
                      {evStatus !== 'resolved' ? (
                        <button 
                          onClick={() => setResolveConfirm(r.id)}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 8px', borderRadius: 6, background: 'var(--green-light)', color: 'var(--green)', border: '1px solid rgba(22,163,74,0.2)', fontSize: 11, fontWeight: 500, cursor: 'pointer', transition: 'all 0.15s' }}
                          onMouseEnter={e => e.currentTarget.style.background = '#bbf7d0'}
                          onMouseLeave={e => e.currentTarget.style.background = 'var(--green-light)'}
                        ><Check size={12} /> Selesai</button>
                      ) : (
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>-</span>
                      )}
                    </td>
                  </tr>
                )
              }) : (
                <tr>
                  <td colSpan="11" style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                    Tidak ada rekaman data yang cocok dengan filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Konfirmasi Selesai */}
      {resolveConfirm && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(15, 23, 42, 0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, animation: isClosing ? 'fadeOut 0.2s forwards' : 'fadeIn 0.2s forwards' }}>
          <div style={{ background: 'var(--white)', padding: 24, borderRadius: 12, width: '90%', maxWidth: 400, boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04)', animation: isClosing ? 'modalOut 0.2s forwards' : 'modalIn 0.2s cubic-bezier(0.16, 1, 0.3, 1)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
              <div style={{ width: 42, height: 42, borderRadius: '50%', background: 'var(--amber-light)', color: 'var(--amber)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <AlertTriangle size={20} strokeWidth={2.5} />
              </div>
              <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-primary)' }}>Konfirmasi Tindakan</div>
            </div>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 24 }}>
              Apakah Anda yakin ancaman ini sudah berhasil ditangani dan perangkat ilegal telah dinonaktifkan di lapangan? Status akan diubah menjadi <strong style={{ color: 'var(--green)', fontWeight: 600 }}>Resolved</strong>.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
              <button 
                onClick={closeModal} 
                style={{ padding: '8px 16px', borderRadius: 8, background: 'var(--white)', border: '1px solid var(--border2)', fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)', cursor: 'pointer', transition: 'all 0.15s' }} 
                onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg)'; e.currentTarget.style.color = 'var(--text-primary)' }} 
                onMouseLeave={e => { e.currentTarget.style.background = 'var(--white)'; e.currentTarget.style.color = 'var(--text-secondary)' }}>
                Batal
              </button>
              <button 
                onClick={handleResolve} 
                style={{ padding: '8px 16px', borderRadius: 8, background: 'var(--green)', border: 'none', fontSize: 13, fontWeight: 500, color: '#fff', cursor: 'pointer', transition: 'background 0.15s' }} 
                onMouseEnter={e => e.currentTarget.style.background = '#15803d'} 
                onMouseLeave={e => e.currentTarget.style.background = 'var(--green)'}>
                Ya, Tandai Selesai
              </button>
            </div>
          </div>
          <style>{`
            @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
            @keyframes fadeOut { from { opacity: 1; } to { opacity: 0; } }
            @keyframes modalIn { from { opacity: 0; transform: scale(0.95) translateY(10px); } to { opacity: 1; transform: scale(1) translateY(0); } }
            @keyframes modalOut { from { opacity: 1; transform: scale(1) translateY(0); } to { opacity: 0; transform: scale(0.95) translateY(10px); } }
          `}</style>
        </div>
      )}
    </div>
  )
}
