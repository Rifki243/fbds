// src/pages/Login.jsx
import { useState } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { Eye, EyeOff, AlertCircle } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import NetworkBackground from '../components/NetworkBackground'
import s from './auth.module.css'

export default function Login() {
  const { signIn } = useAuth()
  const navigate   = useNavigate()
  const location   = useLocation()
  const from       = location.state?.from?.pathname || '/dashboard'

  const [form, setForm]       = useState({ operatorId: '', password: '' })
  const [showPw, setShowPw]   = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState('')

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }))

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')

    if (!form.operatorId) return setError('ID Operator wajib diisi.')
    if (!form.password) return setError('Password wajib diisi.')

    setLoading(true)
    const { error: err } = await signIn({ operatorId: form.operatorId, password: form.password })
    setLoading(false)

    if (err) {
      // Terjemahkan pesan error Supabase ke Bahasa Indonesia
      const msg = {
        'Invalid login credentials': 'ID Operator atau password salah.',
        'User not found': 'ID Operator tidak ditemukan atau belum terdaftar.',
        'Email not confirmed':        'Email belum dikonfirmasi. Cek inbox kamu.',
        'Too many requests':          'Terlalu banyak percobaan. Coba lagi nanti.',
      }
      setError(msg[err.message] || err.message)
      return
    }

    navigate(from, { replace: true })
  }

  return (
    <div className={s.page}>
      <NetworkBackground />
        <div className={s.card}>
          {/* Logo */}
          <div className={s.logo}>
            <div className={s.logoIcon} style={{ width: 44, height: 44, background: 'transparent' }}>
              <img src="/logo.png" alt="Logo FBDS" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
            </div>
            <div>
              <div className={s.logoName}>FBDS</div>
              <div className={s.logoTagline}>Fake BTS Detection <br/> System</div>
            </div>
          </div>

          <h1 className={s.heading}>Masuk ke akun</h1>
          <p className={s.subheading}>Masukkan email dan password untuk melanjutkan.</p>

          {/* Error banner */}
          {error && (
            <div className={s.errorBanner}>
              <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            {/* ID Operator */}
            <div className={s.formGroup}>
              <label className={s.label}>ID Operator</label>
              <input
                className={s.input}
                type="text"
                placeholder="OP-2024-XXXXX"
                value={form.operatorId}
                onChange={set('operatorId')}
                autoComplete="username"
                autoFocus
              />
            </div>

            {/* Password */}
            <div className={s.formGroup}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <label className={s.label}>Password</label>
                <Link to="/forgot-password" style={{ fontSize: 12, color: '#e63950', fontWeight: 500, textDecoration: 'none' }}>
                  Lupa password?
                </Link>
              </div>
              <div className={s.inputWrap}>
                <input
                  className={s.input}
                  type={showPw ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={form.password}
                  onChange={set('password')}
                  autoComplete="current-password"
                />
                <button type="button" className={s.eyeBtn} onClick={() => setShowPw(v => !v)} tabIndex={-1}>
                  {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <button className={s.submitBtn} type="submit" disabled={loading}>
              {loading ? <><div className={s.btnSpinner} /> Masuk...</> : 'Masuk'}
            </button>
          </form>

          <p className={s.footerText}>
            Belum punya akun?{' '}
            <Link to="/signup">Sign Up</Link>
          </p>
        </div>
    </div>
  )
}
