import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Lock, Mail, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export function LoginPage() {
  const { login, logout } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(email, password);
      if (user.role_name === 'admin' || user.role_name === 'production_staff') {
        logout();
        setError('Staff and administrator accounts must sign in at the Admin Portal (/admin/login).');
        return;
      }
      navigate('/dashboard');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="border border-[#181A1D]/15 bg-white p-8">
        <span className="font-mono text-xs uppercase tracking-widest text-[#D95D24]">
          Customer Account Access
        </span>
        <h1 className="mt-2 font-display text-2xl font-bold text-[#181A1D]">Sign in to Studio</h1>

        {error && (
          <div className="mt-4 flex items-center gap-2 border border-red-300 bg-red-50 px-3 py-2.5 text-xs text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block font-mono text-xs uppercase text-[#5C626B]">Email</label>
            <div className="relative mt-1">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C626B]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full border border-[#181A1D]/20 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[#D95D24]"
                placeholder="you@company.com"
              />
            </div>
          </div>

          <div>
            <label className="block font-mono text-xs uppercase text-[#5C626B]">Password</label>
            <div className="relative mt-1">
              <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C626B]" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full border border-[#181A1D]/20 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[#D95D24]"
                placeholder="••••••••"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#181A1D] py-3 text-sm font-semibold text-white transition hover:bg-[#D95D24] disabled:opacity-50"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[#5C626B]">
          New to Digital Heroes?{' '}
          <Link to="/register" className="font-semibold text-[#D95D24] hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

export function AdminLoginPage() {
  const { login, logout } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(email, password);
      if (user.role_name !== 'admin' && user.role_name !== 'production_staff') {
        logout();
        setError('Access denied: administrator or production staff credentials required.');
        return;
      }
      navigate('/admin');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="border border-[#1E3A2F]/40 bg-white p-8">
        <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[#1E3A2F]">
          <ShieldCheck className="h-4 w-4" />
          Internal Production Console
        </div>
        <h1 className="mt-2 font-display text-2xl font-bold text-[#181A1D]">Administrator Sign In</h1>

        {error && (
          <div className="mt-4 flex items-center gap-2 border border-red-300 bg-red-50 px-3 py-2.5 text-xs text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block font-mono text-xs uppercase text-[#5C626B]">Admin Email</label>
            <div className="relative mt-1">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C626B]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full border border-[#181A1D]/20 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[#1E3A2F]"
                placeholder="admin@digitalheroes.co.in"
              />
            </div>
          </div>

          <div>
            <label className="block font-mono text-xs uppercase text-[#5C626B]">Password</label>
            <div className="relative mt-1">
              <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C626B]" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full border border-[#181A1D]/20 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[#1E3A2F]"
                placeholder="••••••••"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#1E3A2F] py-3 text-sm font-semibold text-white transition hover:bg-[#162C23] disabled:opacity-50"
          >
            {loading ? 'Verifying...' : 'Sign In to Production Console'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await register({ email, password, full_name: fullName, company_name: companyName });
      navigate('/dashboard');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="border border-[#181A1D]/15 bg-white p-8">
        <span className="font-mono text-xs uppercase tracking-widest text-[#D95D24]">
          New Customer Account
        </span>
        <h1 className="mt-2 font-display text-2xl font-bold text-[#181A1D]">Create Account</h1>

        {error && (
          <div className="mt-4 flex items-center gap-2 border border-red-300 bg-red-50 px-3 py-2.5 text-xs text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block font-mono text-xs uppercase text-[#5C626B]">Full Name</label>
            <div className="relative mt-1">
              <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C626B]" />
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full border border-[#181A1D]/20 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[#D95D24]"
                placeholder="Maya Lin"
              />
            </div>
          </div>

          <div>
            <label className="block font-mono text-xs uppercase text-[#5C626B]">
              Company / Event Org (Optional)
            </label>
            <input
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="mt-1 w-full border border-[#181A1D]/20 px-3 py-2.5 text-sm outline-none focus:border-[#D95D24]"
              placeholder="Peak Trail Events"
            />
          </div>

          <div>
            <label className="block font-mono text-xs uppercase text-[#5C626B]">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full border border-[#181A1D]/20 px-3 py-2.5 text-sm outline-none focus:border-[#D95D24]"
              placeholder="you@company.com"
            />
          </div>

          <div>
            <label className="block font-mono text-xs uppercase text-[#5C626B]">
              Password (min 6 chars)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full border border-[#181A1D]/20 px-3 py-2.5 text-sm outline-none focus:border-[#D95D24]"
              placeholder="••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#D95D24] py-3 text-sm font-semibold text-white transition hover:bg-[#BF4E1B] disabled:opacity-50"
          >
            {loading ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[#5C626B]">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-[#181A1D] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
