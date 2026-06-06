// src/pages/RiwayatDeteksi.jsx
import { useState, useEffect, useRef } from 'react'
import { Check, ChevronDown, AlertTriangle, FileText, Smartphone } from 'lucide-react'
import { Badge, PageHeader, CardHeader } from '../components/ui'
import { supabase } from '../lib/supabase'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'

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
        style={{ padding: '9px 40px 9px 16px', borderRadius: '8px', border: `1px solid ${isOpen ? 'var(--accent)' : 'var(--border2)'}`, background: 'var(--white)', fontSize: '12.5px', fontWeight: '500', color: 'var(--text-primary)', cursor: 'pointer', boxShadow: '0 1px 3px rgba(0,0,0,0.02)', transition: 'all 0.15s ease', userSelect: 'none', minWidth: '140px' }}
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

export default function RiwayatDeteksi() {
  const [logs, setLogs] = useState([])
  const [timeFilter, setTimeFilter] = useState('all')
  const [opFilter, setOpFilter]     = useState('all')
  const [resolveConfirm, setResolveConfirm] = useState(null)
  const [isClosing, setIsClosing]   = useState(false)
  const [imsiModalData, setImsiModalData] = useState(null)
  const [isImsiClosing, setIsImsiClosing] = useState(false)

  const closeImsiModal = () => {
    setIsImsiClosing(true)
    setTimeout(() => { setImsiModalData(null); setIsImsiClosing(false) }, 200)
  }

  // Generate PDF Laporan Insiden
  const generatePDF = async (record) => {
    const doc = new jsPDF()
    
    doc.setFontSize(85)
    doc.setTextColor(240, 244, 248) 
    doc.text('FBDS CONFIDENTIAL', 33, 282, { angle: 56 })

    doc.setFontSize(18)
    doc.setTextColor(220, 38, 38) 
    doc.text('Laporan Insiden Keamanan Jaringan', 14, 22)
    
    doc.setFontSize(10)
    doc.setTextColor(100)
    const safeId = record.id ? String(record.id) : String(Math.floor(Math.random() * 10000))
    const shortId = `EVT-${safeId.split('-')[0].toUpperCase()}`
    doc.text(`ID Kejadian: ${shortId}`, 14, 30)
    doc.text(`Tanggal Cetak: ${new Date().toLocaleString('id-ID')}`, 14, 36)

    const img = new Image()
    img.src = '/logo.png'
    await new Promise((resolve) => { img.onload = resolve; img.onerror = resolve })
    
    try {
      const imgWidth = 20;
      const imgHeight = (img.height * imgWidth) / img.width;
      doc.addImage(img, 'PNG', 196 - imgWidth, 12, imgWidth, imgHeight)
    } catch (err) {
      console.warn('Gagal memuat logo ke PDF', err)
    }

    // Confidence: predictions_log menyimpan nilai 0-1, tampilkan sebagai %
    const confDisplay = record.confidence != null ? `${(Number(record.confidence) * 100).toFixed(1)}%` : '0.0%'
    const pipelineDisplay = record.pipeline_used || 'Hybrid AE + Random Forest'
    const reconErr = record.reconstruction_error != null ? Number(record.reconstruction_error).toFixed(6) : '-'
    const imsiDisplay = record.unique_imsis?.length > 0 ? record.unique_imsis.join(', ') : (record.imsi || '-')

    autoTable(doc, {
      startY: 45,
      theme: 'grid',
      headStyles: { fillColor: [15, 23, 42] },
      head: [['Parameter', 'Detail Informasi / Deskripsi']],
      body: [
        ['Alarm Title', 'gNB Fake BTS detected alarm'],
        ['Alarm Code', 'NE Alarm - FBDS_001'],
        ['Specific Problem', 'The NGAP associations are disconnected due to unauthorized Base Station interference.'],
        ['Alarm Severity', 'Critical / Major'],
        ['Prediction Time', record.predicted_at ? new Date(record.predicted_at).toLocaleString('id-ID') : '-'],
        ['Detection Time', record.created_at ? new Date(record.created_at).toLocaleString('id-ID') : '-'],
        ['Cell ID', record.cell_id != null ? String(record.cell_id) : '-'],
        ['Operator', record.operator ? String(record.operator) : '-'],
        ['Affected Devices (IMSI)', imsiDisplay],
        ['Location (Lat, Lng)', record.enb_lat && record.enb_lon ? `${record.enb_lat}, ${record.enb_lon}\n ` : '-'],
        ['User Location (Lat, Lng)', record.user_lat && record.user_lon ? `${record.user_lat}, ${record.user_lon}` : '-'],
        ['RSRP / RSRQ', `${record.rsrp || '-'} dBm / ${record.rsrq || '-'} dB`],
        ['ML Label', record.label || '-'],
        ['ML Confidence', confDisplay],
        ['Reconstruction Error (AE)', reconErr],
        ['Pipeline Used', pipelineDisplay],
        ['Root Reason Analysis', `Detection via ML Pipeline (${confDisplay} Confidence level)`],
        ['Ack Information', 'System Auto-Generated by FBDS Engine'],
      ],
      didDrawCell: (data) => {
        if (data.section === 'body' && data.row.index === 9 && data.column.index === 1 && record.enb_lat && record.enb_lon) {
          const url = `https://www.google.com/maps?q=${record.enb_lat},${record.enb_lon}`;
          doc.setFontSize(10);
          doc.setTextColor(37, 99, 235);
          const textWidth = doc.getTextWidth('(Klik untuk Buka di Maps)');
          const padding = data.cell.styles.cellPadding;
          const padLeft = typeof padding === 'object' ? (padding.left || 4) : (padding || 4);
          const padBottom = typeof padding === 'object' ? (padding.bottom || 4) : (padding || 4);
          const startX = data.cell.x + padLeft; 
          const startY = data.cell.y + data.cell.height - padBottom - 0.8; 
          doc.text('(Klik untuk Buka di Maps)', startX, startY);
          doc.link(startX, startY - 4, textWidth, 5, { url: url });
        }
      }
    })

    const finalY = (doc.lastAutoTable && doc.lastAutoTable.finalY) ? doc.lastAutoTable.finalY : 150
    doc.setFontSize(11)
    doc.setTextColor(15, 23, 42)
    doc.setFont(undefined, 'bold')
    doc.text('Handling Suggestions (Rekomendasi Penanganan):', 14, finalY + 12)
    doc.setFontSize(9)
    doc.setFont(undefined, 'normal')
    doc.setTextColor(50)
    const suggestions = [
      "1. Check whether the network is normal and identify the location of the unauthorized gNB.",
      "2. If confirmed as Fake BTS, isolate the frequency or cell sector affected.",
      "3. Contact field maintenance personnel (NOC) to verify the physical site location.",
      "4. After the illegal equipment is removed, check whether the signal interference is cleared.",
      "5. Contact FBDS Technical Support for further log analysis."
    ]
    let currentY = finalY + 18
    suggestions.forEach((line) => { doc.text(line, 14, currentY); currentY += 6 })

    doc.setFontSize(8)
    doc.setTextColor(150)
    doc.text('Laporan ini dihasilkan secara otomatis oleh FBDS (Fake BTS Detection System).', 14, currentY + 10)
    doc.text('Harap serahkan dokumen ini kepada teknisi lapangan untuk investigasi lebih lanjut.', 14, currentY + 15)
    doc.save(`Laporan_Insiden_${shortId}.pdf`)
  }

  useEffect(() => {
    const fetchLogs = async () => { 
      // Ambil dari predictions_log (Fake BTS saja), join bts_readings untuk field teknis
      const { data } = await supabase
        .from('predictions_log')
        .select('*, bts_readings(imsi, operator, lac, rsrp, rsrq, arfcn, mcc, mnc, incident_status)')
        .eq('label', 'Fake BTS')
        .order('predicted_at', { ascending: false })
        .limit(1000)

      if (data) {
        const groupedMap = new Map()
        data.forEach(p => {
          const key = p.cell_id || p.id
          if (!groupedMap.has(key)) {
            groupedMap.set(key, {
              ...p,
              imsi: p.bts_readings?.imsi,
              operator: p.bts_readings?.operator,
              lac: p.bts_readings?.lac,
              rsrp: p.bts_readings?.rsrp,
              rsrq: p.bts_readings?.rsrq,
              incident_status: p.bts_readings?.incident_status,
              count: 1,
              reading_ids: p.bts_reading_id ? [p.bts_reading_id] : [],
              unique_imsis: p.bts_readings?.imsi ? [p.bts_readings.imsi] : []
            })
          } else {
            const existing = groupedMap.get(key)
            existing.count += 1
            if (p.bts_reading_id && !existing.reading_ids.includes(p.bts_reading_id)) existing.reading_ids.push(p.bts_reading_id)
            if (p.bts_readings?.imsi && !existing.unique_imsis.includes(p.bts_readings.imsi)) existing.unique_imsis.push(p.bts_readings.imsi)
            if (p.bts_readings?.incident_status !== 'resolved' && existing.incident_status === 'resolved') existing.incident_status = p.bts_readings?.incident_status
          }
        })
        setLogs(Array.from(groupedMap.values()))
      }
    }
    fetchLogs()

    // Realtime: dengarkan predictions_log baru
    const channel = supabase.channel('riwayat-predictions')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'predictions_log' }, async payload => {
        if (payload.new.label === 'Fake BTS') {
          // Fetch detail bts_readings
          let btsDetail = {}
          if (payload.new.bts_reading_id) {
            const { data } = await supabase.from('bts_readings').select('imsi, operator, lac, rsrp, rsrq, incident_status').eq('id', payload.new.bts_reading_id).single()
            if (data) btsDetail = data
          }
          const enriched = { ...payload.new, ...btsDetail }
          setLogs(prev => {
            const key = enriched.cell_id || enriched.id
            const existingIdx = prev.findIndex(l => (l.cell_id || l.id) === key)
            let newList = [...prev]
            if (existingIdx !== -1) {
              const existing = newList[existingIdx]
              newList.splice(existingIdx, 1)
              const currentImsis = existing.unique_imsis || (existing.imsi ? [existing.imsi] : [])
              if (enriched.imsi && !currentImsis.includes(enriched.imsi)) currentImsis.push(enriched.imsi)
              newList.unshift({ ...enriched, count: (existing.count || 1) + 1, reading_ids: [...(existing.reading_ids || []), enriched.bts_reading_id].filter(Boolean), unique_imsis: currentImsis })
            } else {
              newList.unshift({ ...enriched, count: 1, reading_ids: enriched.bts_reading_id ? [enriched.bts_reading_id] : [], unique_imsis: enriched.imsi ? [enriched.imsi] : [] })
            }
            return newList
          })
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'bts_readings' }, payload => {
        // Update incident_status di logs jika bts_readings di-update
        setLogs(prev => prev.map(log =>
          (log.reading_ids || []).includes(payload.new.id) || log.bts_reading_id === payload.new.id
            ? { ...log, incident_status: payload.new.incident_status }
            : log
        ))
      })
      .subscribe()

    return () => supabase.removeChannel(channel)
  }, [])

  const closeModal = () => {
    setIsClosing(true)
    setTimeout(() => { setResolveConfirm(null); setIsClosing(false) }, 200)
  }

  const handleResolve = async () => {
    if (!resolveConfirm) return
    const id = resolveConfirm
    const targetLog = logs.find(l => l.id === id)
    closeModal()

    // Optimistic UI
    setLogs(prev => prev.map(log => log.id === id ? { ...log, incident_status: 'resolved' } : log))
    window.dispatchEvent(new Event('threatResolved'))

    if (targetLog) {
      const recentResolved = JSON.parse(localStorage.getItem('recentResolved') || '[]')
      recentResolved.unshift({ ...targetLog, incident_status: 'resolved', resolved_at: new Date().toISOString() })
      localStorage.setItem('recentResolved', JSON.stringify(recentResolved.slice(0, 10)))
    }

    // Update di bts_readings (sumber incident_status)
    const idsToUpdate = targetLog?.reading_ids?.length > 0 ? targetLog.reading_ids : (targetLog?.bts_reading_id ? [targetLog.bts_reading_id] : [])
    if (idsToUpdate.length > 0) {
      const { error } = await supabase
        .from('bts_readings')
        .update({ incident_status: 'resolved' })
        .in('id', idsToUpdate)

      if (error) {
        alert('Gagal mengupdate status: ' + error.message)
      } else if (targetLog) {
        const TELEGRAM_TOKEN = "TOKEN_DARI_BOTFATHER"
        const TELEGRAM_CHAT_ID = "-100123456789"
        const pesan = `✅ *ANCAMAN TELAH DISELESAIKAN* ✅\n\n📍 *Cell ID:* \`${targetLog.cell_id || 'Unknown'}\`\n👮 *Tindakan:* Perangkat ilegal di koordinat ${targetLog.enb_lat || '-'}, ${targetLog.enb_lon || '-'} telah ditangani. Sistem kembali aman.`
        fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text: pesan, parse_mode: 'Markdown' })
        }).catch(err => console.error('Gagal kirim Telegram:', err))
      }
    }
  }

  // Filter
  let filtered = logs
  if (timeFilter !== 'all') {
    const days = parseInt(timeFilter, 10)
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - days)
    filtered = filtered.filter(r => new Date(r.predicted_at || r.created_at) >= cutoff)
  }
  if (opFilter !== 'all') {
    filtered = filtered.filter(r => (r.operator || '').toLowerCase().includes(opFilter.toLowerCase()))
  }

  return (
    <div>
      <div style={{ display:'flex', gap:10, marginBottom:16, flexWrap:'wrap' }}>
        <ElegantSelect value={timeFilter} onChange={setTimeFilter} options={[{value:'7',label:'7 Hari Terakhir'},{value:'30',label:'30 Hari'},{value:'all',label:'Semua Waktu'}]} />
        <ElegantSelect value={opFilter} onChange={setOpFilter} options={[
          {value:'all',label:'Semua Operator'},
          {value:'telkomsel',label:'Telkomsel'},
          {value:'indosat',label:'Indosat'},
          {value:'xl',label:'XL Axiata'},
          {value:'smartfren',label:'Smartfren'}
        ]} />
      </div>

      <style>{`
        .custom-table-scroll::-webkit-scrollbar { width: 6px; height: 6px; }
        .custom-table-scroll::-webkit-scrollbar-track { background: transparent; }
        .custom-table-scroll::-webkit-scrollbar-thumb { background: var(--border2); border-radius: 10px; }
        .custom-table-scroll::-webkit-scrollbar-thumb:hover { background: var(--text-muted); }
      `}</style>

      <div style={{ background:'var(--white)', border:'1px solid var(--border)', borderRadius:'var(--radius-lg)', overflow:'hidden' }}>
        <div className="custom-table-scroll" style={{ overflowX:'auto', maxHeight: '72.6vh', overflowY: 'auto' }}>
          <table style={{ width:'100%', borderCollapse:'collapse' }}>
            <thead><tr>{['ID Kejadian','Tanggal & Waktu','Lokasi BTS (Lat, Lng)','Cell ID','LAC','Operator','Device Terdampak','Rec. Error','Status', 'Aksi'].map(h=>(
              <th key={h} style={{ position: 'sticky', top: 0, zIndex: 10, padding:'10px 10px', textAlign: (h === 'Status' || h === 'Aksi') ? 'center' : 'left', fontSize:11, fontWeight:600, color:'var(--text-muted)', letterSpacing:1, textTransform:'uppercase', background:'var(--bg)', borderBottom:'1px solid var(--border)', whiteSpace:'nowrap' }}>{h}</th>
            ))}</tr></thead>
            <tbody>
              {filtered.length > 0 ? filtered.map((r, index) => {
                const safeId  = r.id ? String(r.id) : String(index)
                const shortId = `EVT-${safeId.split('-')[0].toUpperCase()}`
                const dateStr = (r.predicted_at || r.created_at) ? new Date(r.predicted_at || r.created_at).toLocaleString('id-ID', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit', second:'2-digit'}) : '-'
                const locStr  = r.enb_lat && r.enb_lon ? `${Number(r.enb_lat).toFixed(4)}, ${Number(r.enb_lon).toFixed(4)}` : '-'
                const evStatus = r.incident_status || 'Fake BTS'
                const reconDisplay = r.reconstruction_error != null ? Number(r.reconstruction_error).toFixed(4) : '-'

                return (
                  <tr key={r.id || index} onMouseEnter={e=>e.currentTarget.style.background='var(--bg)'} onMouseLeave={e=>e.currentTarget.style.background=''}>
                    <td style={{ padding:'11px 10px', fontFamily:'DM Mono,monospace', fontSize:12, color:'var(--text-primary)', borderBottom:'1px solid var(--border)' }}>{shortId}</td>
                    <td style={{ padding:'11px 10px', fontSize:12, color:'var(--text-secondary)', borderBottom:'1px solid var(--border)', whiteSpace:'nowrap' }}>{dateStr}</td>
                    <td style={{ padding:'11px 30px', fontSize:12, color:'var(--text-secondary)', borderBottom:'1px solid var(--border)' }}>{locStr}</td>
                <td style={{ padding:'11px 25px', fontFamily:'DM Mono,monospace', fontSize:12, color:'var(--text-primary)', borderBottom:'1px solid var(--border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {r.cell_id || '-'}
                    {r.count > 1 && <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--red)', background: 'var(--red-light)', padding: '2px 6px', borderRadius: 10 }}>{r.count}x</span>}
                  </div>
                </td>
                    <td style={{ padding:'11px 5px', fontSize:12, color:'var(--text-secondary)', borderBottom:'1px solid var(--border)' }}>{r.lac || '-'}</td>
                    <td style={{ padding:'11px 10px', fontSize:12, color:'var(--text-secondary)', borderBottom:'1px solid var(--border)' }}>{r.operator || '-'}</td>
                    <td style={{ padding:'11px 13px', fontFamily:'DM Mono,monospace', fontSize:12, color:'var(--text-secondary)', borderBottom:'1px solid var(--border)' }}>
                      {r.unique_imsis?.length > 1 
                        ? <span title="Klik untuk melihat semua Device" onClick={() => setImsiModalData(r)} style={{ cursor: 'pointer' }}>
                            {r.unique_imsis[0]}{' '}
                            <strong style={{ color: 'var(--accent2)', textDecoration: 'underline' }}>(+{r.unique_imsis.length - 1} lainnya)</strong>
                          </span> 
                        : (r.imsi || '-')}
                    </td>
                    <td style={{ padding:'11px 23px', fontFamily:'DM Mono,monospace', fontSize:12, color:'var(--text-muted)', borderBottom:'1px solid var(--border)' }}>{reconDisplay}</td>
                    <td style={{ padding:'11px 12px', borderBottom:'1px solid var(--border)', whiteSpace:'nowrap', textAlign:'center' }}><Badge color={evStatus === 'resolved' ? 'green' : 'red'}>{evStatus === 'resolved' ? 'Resolved' : 'Fake BTS'}</Badge></td>
                    <td style={{ padding:'11px 10px', borderBottom:'1px solid var(--border)', whiteSpace:'nowrap' }}>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {evStatus !== 'resolved' && (
                          <button 
                            onClick={() => setResolveConfirm(r.id)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 8px', borderRadius: 6, background: 'var(--green-light)', color: 'var(--green)', border: '1px solid rgba(22,163,74,0.2)', fontSize: 11, fontWeight: 500, cursor: 'pointer', transition: 'all 0.15s' }}
                            onMouseEnter={e => e.currentTarget.style.background = '#bbf7d0'}
                            onMouseLeave={e => e.currentTarget.style.background = 'var(--green-light)'}
                          ><Check size={12} /> Selesai</button>
                        )}
                        <button 
                          onClick={() => generatePDF(r)}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 8px', borderRadius: 6, background: 'var(--accent2-light)', color: 'var(--accent2)', border: '1px solid rgba(59,130,246,0.2)', fontSize: 11, fontWeight: 500, cursor: 'pointer', transition: 'all 0.15s' }}
                          onMouseEnter={e => e.currentTarget.style.background = '#bfdbfe'}
                          onMouseLeave={e => e.currentTarget.style.background = 'var(--accent2-light)'}
                          title="Cetak Laporan PDF"
                        ><FileText size={12} /> PDF</button>
                      </div>
                    </td>
                  </tr>
                )
              }) : (
                <tr>
                  <td colSpan="12" style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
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
          <div style={{ background: 'var(--white)', padding: 24, borderRadius: 12, width: '90%', maxWidth: 400, boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)', animation: isClosing ? 'modalOut 0.2s forwards' : 'modalIn 0.2s cubic-bezier(0.16, 1, 0.3, 1)' }}>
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
              <button onClick={closeModal} style={{ padding: '8px 16px', borderRadius: 8, background: 'var(--white)', border: '1px solid var(--border2)', fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)', cursor: 'pointer', transition: 'all 0.15s' }} onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg)'; e.currentTarget.style.color = 'var(--text-primary)' }} onMouseLeave={e => { e.currentTarget.style.background = 'var(--white)'; e.currentTarget.style.color = 'var(--text-secondary)' }}>
                Batal
              </button>
              <button onClick={handleResolve} style={{ padding: '8px 16px', borderRadius: 8, background: 'var(--green)', border: 'none', fontSize: 13, fontWeight: 500, color: '#fff', cursor: 'pointer', transition: 'background 0.15s' }} onMouseEnter={e => e.currentTarget.style.background = '#15803d'} onMouseLeave={e => e.currentTarget.style.background = 'var(--green)'}>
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

      {/* Modal List IMSI / Device Terdampak */}
      {imsiModalData && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(15, 23, 42, 0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, animation: isImsiClosing ? 'fadeOut 0.2s forwards' : 'fadeIn 0.2s forwards' }} onClick={closeImsiModal}>
          <div style={{ background: 'var(--white)', padding: 24, borderRadius: 12, width: '90%', maxWidth: 400, boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)', animation: isImsiClosing ? 'modalOut 0.2s forwards' : 'modalIn 0.2s cubic-bezier(0.16, 1, 0.3, 1)' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'var(--accent2-light)', color: 'var(--accent2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Smartphone size={18} />
              </div>
              <div>
                <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-primary)' }}>Detail Device Terdampak</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Cell ID Target: {imsiModalData.cell_id || 'Unknown'}</div>
              </div>
            </div>
            
            <div style={{ maxHeight: '45vh', overflowY: 'auto', paddingRight: 4, margin: '16px 0' }} className="custom-table-scroll">
              <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
                {imsiModalData.unique_imsis.map((imsi, idx) => (
                  <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', borderBottom: idx < imsiModalData.unique_imsis.length - 1 ? '1px solid var(--border)' : 'none', background: idx % 2 === 0 ? 'var(--white)' : 'var(--bg)' }}>
                    <div style={{ width: 24, height: 24, borderRadius: '50%', background: 'var(--bg2)', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 600 }}>{idx + 1}</div>
                    <div style={{ fontSize: 13, fontFamily: 'DM Mono, monospace', color: 'var(--text-secondary)', fontWeight: 500 }}>{imsi}</div>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button onClick={closeImsiModal} style={{ padding: '8px 16px', borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border2)', fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', cursor: 'pointer', transition: 'all 0.15s' }} onMouseEnter={e => e.currentTarget.style.background = 'var(--border)'} onMouseLeave={e => e.currentTarget.style.background = 'var(--bg)'}>
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
