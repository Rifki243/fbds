// src/context/AuthContext.jsx
import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(null)
  const [loading, setLoading] = useState(true) // true saat cek session awal

  useEffect(() => {
    // Ambil session yang sudah ada (refresh halaman)
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null)
      setLoading(false)
    })

    // Dengarkan perubahan auth state (login, logout, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
    })

    return () => subscription.unsubscribe()
  }, [])

  // ── Auth actions ────────────────────────────────────────────────────────────

  async function signUp({ email, password, fullName, operatorId, role }) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, operator_id: operatorId, role: role || 'Operator' },
        // Arahkan user ke halaman login secara paksa setelah klik link dari email
        emailRedirectTo: `${window.location.origin}/login`,
      },
    })
    return { data, error }
  }

  async function signIn({ operatorId, password }) {
    // Panggil fungsi RPC di Supabase untuk mencari Email asli berdasarkan ID Operator
    const { data: foundEmail, error: rpcError } = await supabase.rpc('get_email_by_operator_id', { op_id: operatorId })
    
    if (rpcError || !foundEmail) {
      return { error: { message: 'User not found' } }
    }

    // Jika ketemu, gunakan Email tersebut untuk melakukan login Auth biasa
    const { data, error } = await supabase.auth.signInWithPassword({ email: foundEmail, password })
    return { data, error }
  }

  async function signOut() {
    await supabase.auth.signOut()
  }

  async function resetPassword(email) {
    const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    return { data, error }
  }

  async function updatePassword(newPassword) {
    const { data, error } = await supabase.auth.updateUser({ password: newPassword })
    return { data, error }
  }

  const value = { user, loading, signUp, signIn, signOut, resetPassword, updatePassword }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
