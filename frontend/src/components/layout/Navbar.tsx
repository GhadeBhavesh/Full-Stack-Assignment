import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Layers, Menu, ShoppingBag, ShieldCheck, User, X, LogOut } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useCart } from '../../hooks/useCart';

export function Navbar() {
  const { user, logout } = useAuth();
  const { itemCount } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition-colors ${
      isActive ? 'text-[#D95D24]' : 'text-[#181A1D]/80 hover:text-[#181A1D]'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-[#181A1D]/10 bg-[#F5F4F0]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center bg-[#181A1D] text-white">
            <Layers className="h-5 w-5 text-[#D95D24]" />
          </div>
          <div>
            <span className="font-display text-lg font-bold tracking-tight text-[#181A1D]">
              DIGITAL HEROES
            </span>
            <span className="ml-2 hidden border border-[#181A1D]/20 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-[#5C626B] sm:inline-block">
              PRINT STUDIO
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-7 md:flex">
          <NavLink to="/catalogue" className={navLinkClass}>
            Catalogue
          </NavLink>
          <NavLink to="/designer" className={navLinkClass}>
            Design Studio
          </NavLink>
          <NavLink to="/csv-merge" className={navLinkClass}>
            CSV Merge
          </NavLink>
          <NavLink to="/gallery" className={navLinkClass}>
            Work Gallery
          </NavLink>
          <NavLink to="/about" className={navLinkClass}>
            About
          </NavLink>
          <NavLink to="/contact" className={navLinkClass}>
            Contact
          </NavLink>
        </nav>

        <div className="flex items-center gap-3">
          <Link
            to="/cart"
            className="relative flex items-center gap-1.5 border border-[#181A1D]/15 bg-white px-3 py-1.5 text-sm font-medium text-[#181A1D] transition hover:border-[#181A1D]"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="hidden sm:inline">Cart</span>
            <span className="font-mono text-xs font-semibold text-[#D95D24]">{itemCount}</span>
          </Link>

          {user ? (
            <div className="hidden items-center gap-2 md:flex">
              {user.role_name === 'admin' || user.role_name === 'production_staff' ? (
                <Link
                  to="/admin"
                  className="flex items-center gap-1.5 bg-[#1E3A2F] px-3 py-1.5 text-sm font-medium text-white transition hover:bg-[#162C23]"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Production
                </Link>
              ) : null}
              <Link
                to="/dashboard"
                className="flex items-center gap-1.5 bg-[#181A1D] px-3 py-1.5 text-sm font-medium text-white transition hover:bg-[#26292E]"
              >
                <User className="h-4 w-4" />
                {user.full_name.split(' ')[0]}
              </Link>
              <button
                onClick={() => {
                  logout();
                  navigate('/');
                }}
                title="Sign out"
                className="p-2 text-[#5C626B] hover:text-[#181A1D]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="hidden items-center gap-2 md:flex">
              <Link
                to="/login"
                className="px-3 py-1.5 text-sm font-medium text-[#181A1D] hover:text-[#D95D24]"
              >
                Sign in
              </Link>
              <Link
                to="/register"
                className="bg-[#D95D24] px-3.5 py-1.5 text-sm font-medium text-white transition hover:bg-[#BF4E1B]"
              >
                Get Started
              </Link>
            </div>
          )}

          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="p-2 text-[#181A1D] md:hidden"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-[#181A1D]/10 bg-[#F5F4F0] px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3">
            <Link to="/catalogue" onClick={() => setMobileOpen(false)} className="text-sm font-medium">
              Catalogue
            </Link>
            <Link to="/designer" onClick={() => setMobileOpen(false)} className="text-sm font-medium">
              Design Studio
            </Link>
            <Link to="/csv-merge" onClick={() => setMobileOpen(false)} className="text-sm font-medium">
              CSV Variable-Data Merge
            </Link>
            <Link to="/gallery" onClick={() => setMobileOpen(false)} className="text-sm font-medium">
              Work Gallery
            </Link>
            <Link to="/about" onClick={() => setMobileOpen(false)} className="text-sm font-medium">
              About
            </Link>
            <Link to="/contact" onClick={() => setMobileOpen(false)} className="text-sm font-medium">
              Contact
            </Link>
            <hr className="border-[#181A1D]/10" />
            {user ? (
              <>
                <Link to="/dashboard" onClick={() => setMobileOpen(false)} className="text-sm font-semibold">
                  Customer Dashboard
                </Link>
                {(user.role_name === 'admin' || user.role_name === 'production_staff') && (
                  <Link to="/admin" onClick={() => setMobileOpen(false)} className="text-sm font-semibold text-[#1E3A2F]">
                    Admin Production Console
                  </Link>
                )}
                <button
                  onClick={() => {
                    logout();
                    setMobileOpen(false);
                    navigate('/');
                  }}
                  className="text-left text-sm text-[#D95D24]"
                >
                  Sign out
                </button>
              </>
            ) : (
              <div className="flex gap-3 pt-1">
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="border border-[#181A1D]/20 px-4 py-2 text-sm font-medium"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="bg-[#D95D24] px-4 py-2 text-sm font-medium text-white"
                >
                  Register
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
