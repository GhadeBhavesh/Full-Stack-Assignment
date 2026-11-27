import { Link } from 'react-router-dom';
import { Layers } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-[#181A1D]/15 bg-[#181A1D] text-white">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-[#D95D24]" />
              <span className="font-display text-lg font-bold tracking-tight">DIGITAL HEROES</span>
            </div>
            <p className="text-sm leading-relaxed text-white/65">
              Boutique industrial web-to-print studio. Six specialized production divisions under one
              roof—from instant pricing to 300 DPI print-ready output.
            </p>
            <p className="font-mono text-xs text-white/45">
              MANCHESTER · BRISTOL · DIGITALHEROES.CO.IN
            </p>
          </div>

          <div>
            <h4 className="font-mono text-xs font-semibold uppercase tracking-widest text-white/50">
              Six Divisions
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm text-white/75">
              <li><Link to="/catalogue?category=labels-stickers" className="hover:text-[#D95D24]">Labels & Stickers</Link></li>
              <li><Link to="/catalogue?category=race-event-numbers" className="hover:text-[#D95D24]">Race & Event Numbers</Link></li>
              <li><Link to="/catalogue?category=mtb-boards" className="hover:text-[#D95D24]">MTB Boards</Link></li>
              <li><Link to="/catalogue?category=stamps" className="hover:text-[#D95D24]">Industrial Stamps</Link></li>
              <li><Link to="/catalogue?category=trophies" className="hover:text-[#D95D24]">Trophies & Awards</Link></li>
              <li><Link to="/catalogue?category=laser-cut-work" className="hover:text-[#D95D24]">Laser-Cut Work</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-mono text-xs font-semibold uppercase tracking-widest text-white/50">
              Platform Tools
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm text-white/75">
              <li><Link to="/designer" className="hover:text-[#D95D24]">Web-to-Print Designer</Link></li>
              <li><Link to="/csv-merge" className="hover:text-[#D95D24]">CSV Variable-Data Merge</Link></li>
              <li><Link to="/gallery" className="hover:text-[#D95D24]">Real Work Gallery</Link></li>
              <li><Link to="/dashboard" className="hover:text-[#D95D24]">Customer Portal & Proofs</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-mono text-xs font-semibold uppercase tracking-widest text-white/50">
              Studio & Support
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm text-white/75">
              <li><Link to="/about" className="hover:text-[#D95D24]">About Our Print House</Link></li>
              <li><Link to="/contact" className="hover:text-[#D95D24]">Contact Pre-Press</Link></li>
              <li><Link to="/login" className="hover:text-[#D95D24]">Account Sign In</Link></li>
              <li><Link to="/admin" className="hover:text-[#D95D24]">Production Console</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-8 text-xs text-white/45 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} Digital Heroes Print Studio. All rights reserved.</p>
          <p className="font-mono">300 DPI PRE-PRESS · STRIPE TEST MODE · XERO-READY LEDGER</p>
        </div>
      </div>
    </footer>
  );
}
