import { Upload } from 'lucide-react'

export default function PersonalInfo() {
  return (
    <div className="pi-page-wrapper">
      <style>{`
        .pi-page-wrapper {
          --bg-dark: rgb(15, 23, 42);
          --bg-card: rgb(30, 41, 59);
          --border-color: rgb(51, 65, 85);
          --text-primary: rgb(241, 245, 249);
          --text-secondary: rgb(148, 163, 184);
          --accent-coral: rgb(244, 63, 94);
          --accent-coral-hover: rgb(225, 29, 72);

          background-color: var(--bg-dark);
          min-height: 100vh;
          padding: 40px 20px;
          font-family: 'DM Sans', sans-serif;
        }
        .pi-container {
          max-width: 1100px;
          margin: 0 auto;
          background-color: var(--bg-card);
          border-radius: 16px;
          padding: 28px 32px;
        }
        .pi-header {
          display: flex;
          align-items: flex-start;
          gap: 20px;
          padding-bottom: 24px;
          border-bottom: 1px solid var(--border-color);
        }
      .pi-avatar-container {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
      }
      .pi-avatar-container .pi-btn-outline {
        padding: 5px 10px;
        font-size: 11px;
        gap: 5px;
      }
        .pi-avatar {
          width: 80px;
          height: 80px;
          border-radius: 50%;
          background-color: var(--accent-coral);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 28px;
          font-weight: 600;
          color: white;
          flex-shrink: 0;
        }
        .pi-user-info {
          flex-grow: 1;
          margin-top: 18px;
        }
        .pi-user-name {
          font-size: 18px;
          font-weight: 700;
          color: var(--text-primary);
        }
        .pi-user-id {
          font-size: 13px;
          color: var(--text-secondary);
          margin-top: 4px;
        }
        .pi-btn-outline {
        display: flex;
        align-items: center;
        gap: 6px;
          padding: 8px 16px;
          font-size: 13px;
          font-weight: 500;
          color: var(--text-secondary);
          background-color: transparent;
          border: 1px solid var(--border-color);
          border-radius: 8px;
          cursor: pointer;
          transition: all 0.2s ease;
        }
        .pi-btn-outline:hover {
          background-color: var(--border-color);
          color: var(--text-primary);
        }
        .pi-form-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 20px 28px;
          margin-top: 24px;
        }
        .pi-form-group {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .pi-label {
          font-size: 13px;
          font-weight: 500;
          color: var(--text-secondary);
        }
        .pi-input {
          width: 100%;
          padding: 10px 14px;
          font-size: 14px;
          color: var(--text-primary);
          background-color: var(--bg-dark);
          border: 1px solid var(--border-color);
          border-radius: 8px;
          outline: none;
          transition: all 0.2s ease;
        }
        .pi-input::placeholder {
          color: rgb(100, 116, 139);
        }
        .pi-input:focus {
          border-color: var(--accent-coral);
          box-shadow: 0 0 0 3px rgba(244, 63, 94, 0.3);
        }
        .pi-actions {
          display: flex;
          justify-content: flex-end;
          gap: 12px;
          margin-top: 32px;
        }
        .pi-btn-primary {
          padding: 9px 20px;
          font-size: 13px;
          font-weight: 600;
          color: white;
          background-color: var(--accent-coral);
          border: none;
          border-radius: 8px;
          cursor: pointer;
          transition: background-color 0.2s ease;
        }
        .pi-btn-primary:hover {
          background-color: var(--accent-coral-hover);
        }
        @media (max-width: 768px) {
          .pi-form-grid { grid-template-columns: 1fr; }
          .pi-header { flex-direction: column; align-items: flex-start; }
        }
      `}</style>

      <div className="pi-container">
        <header className="pi-header">
          <div className="pi-avatar-container">
            <div className="pi-avatar">DA</div>
            <button className="pi-btn-outline">
              <Upload size={12} /> Ubah Foto
            </button>
          </div>
          <div className="pi-user-info">
            <div className="pi-user-name">Danindra Agni Pradipa</div>
            <div className="pi-user-id">ID Operator: 1101223182</div>
          </div>
        </header>

        <form className="pi-form-grid">
          {/* Kolom Kiri */}
          <div className="pi-form-group">
            <label className="pi-label">Nama Lengkap</label>
            <input className="pi-input" type="text" value="Danindra Agni Pradipa" />
          </div>
          <div className="pi-form-group">
            <label className="pi-label">ID Operator</label>
            <input className="pi-input" type="text" value="1101223182" readOnly />
          </div>
          <div className="pi-form-group">
            <label className="pi-label">Divisi</label>
            <input className="pi-input" type="text" placeholder="Masukkan divisi Anda..." />
          </div>
          <div className="pi-form-group">
            <label className="pi-label">Instansi</label>
            <input className="pi-input" type="text" placeholder="Masukkan instansi Anda..." />
          </div>

          {/* Kolom Kanan */}
          <div className="pi-form-group">
            <label className="pi-label">Email</label>
            <input className="pi-input" type="email" value="danindraaa23@gmail.com" />
          </div>
          <div className="pi-form-group">
            <label className="pi-label">Telepon</label>
            <input className="pi-input" type="tel" placeholder="Masukkan nomor telepon..." />
          </div>
          <div className="pi-form-group">
            <label className="pi-label">LinkedIn URL</label>
            <input className="pi-input" type="url" placeholder="Masukkan URL LinkedIn..." />
          </div>
          <div className="pi-form-group">
            <label className="pi-label">Wilayah Tugas</label>
            <input className="pi-input" type="text" placeholder="Masukkan wilayah tugas..." />
          </div>
        </form>

        <div className="pi-actions">
          <button className="pi-btn-outline">Batal</button>
          <button className="pi-btn-primary">Simpan Perubahan</button>
        </div>
      </div>
    </div>
  )
}