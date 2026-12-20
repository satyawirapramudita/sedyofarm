'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { LockKeyhole, Phone, Eye, EyeOff, Sprout } from 'lucide-react';
import { triggerNavigationSkeleton } from '@/components/ui/navigation-progress';

/**
 * Portal Login form (Peternak, Admin, & Super Admin).
 * Supports WhatsApp number or email login without obsolete OAuth/manual-approval notices.
 */
export default function LoginForm() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });
      const j = await r.json();
      if (!r.ok) {
        setError(j.error || 'Login gagal.');
        return;
      }
      const dest =
        j.user.role === 'admin' || j.user.role === 'super_admin' ? '/admin/dashboard' : '/seller/dashboard';
      triggerNavigationSkeleton(dest);
      router.push(dest);
      router.refresh();
    } catch {
      setError('Tidak dapat terhubung ke server.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="form-card card">
      <div className="w-12 h-12 rounded-xl bg-forest-900 text-harvest grid place-items-center mx-auto">
        <Sprout size={24} />
      </div>
      <div className="text-center mt-4">
        <h1 className="h2 text-forest-900">Masuk ke Portal</h1>
        <p className="text-sm text-muted mt-1.5">
          Portal Peternak &amp; Admin sedyofarm (Aksara Peduli FKH UGM).
        </p>
      </div>

      <form onSubmit={submit} className="space-y-4 mt-6">
        <div className="field">
          <label className="label">Nomor WhatsApp atau Email *</label>
          <div className="relative">
            <Phone size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              className="input !pl-10"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="+628... atau nama@email.com"
              autoComplete="username"
            />
          </div>
          <p className="text-xs text-muted">
            Peternak dapat masuk langsung menggunakan nomor WhatsApp terdaftar (email bersifat opsional).
          </p>
        </div>

        <div className="field">
          <label className="label">Kata Sandi *</label>
          <div className="relative">
            <LockKeyhole size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              className="input !pl-10 !pr-11"
              type={show ? 'text' : 'password'}
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 8 karakter"
              autoComplete="current-password"
            />
            <button
              type="button"
              aria-label="Tampilkan kata sandi"
              onClick={() => setShow(!show)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted"
            >
              {show ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </div>

        {error && <div className="notice notice-red">{error}</div>}

        <button className="btn btn-primary w-full" disabled={busy}>
          {busy ? 'Memeriksa...' : 'Masuk ke Portal'}
        </button>
      </form>

      <div className="text-center text-sm text-muted mt-6">
        Belum punya akun peternak?{' '}
        <Link className="font-extrabold text-forest-700" href="/auth/register">
          Daftar sekarang
        </Link>
      </div>
    </div>
  );
}
