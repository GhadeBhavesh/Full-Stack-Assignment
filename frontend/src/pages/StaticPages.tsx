import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Mail, MapPin, Phone } from 'lucide-react';

const GALLERY_ITEMS = [
  {
    title: 'Peak Enduro Stage 1 Rider Plates',
    division: 'MTB Boards',
    spec: '195×180mm · 1.2mm Polypropylene · Anti-Mud Matte',
    img: 'https://images.unsplash.com/photo-1544191696-102dbdaeeaa0?auto=format&fit=crop&w=800&q=80',
  },
  {
    title: 'London Half Marathon Tyvek Bibs',
    division: 'Race & Event Numbers',
    spec: '210×148mm · 105gsm DuPont Tyvek · CSV Merged 3,500 Rows',
    img: 'https://images.unsplash.com/photo-1552674605-db6ffd4facb5?auto=format&fit=crop&w=800&q=80',
  },
  {
    title: 'Botanica Apothecary Roll Labels',
    division: 'Labels & Stickers',
    spec: '100×60mm · Waterproof BOPP · Satin Varnish',
    img: 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?auto=format&fit=crop&w=800&q=80',
  },
  {
    title: 'Foundry QC Self-Inking Stamps',
    division: 'Stamps',
    spec: '58×22mm · 600 DPI Laser-Engraved Rubber Die',
    img: 'https://images.unsplash.com/photo-1586075010923-2dd4570fb338?auto=format&fit=crop&w=800&q=80',
  },
  {
    title: 'Architectural Summit Podium Trophies',
    division: 'Trophies',
    spec: '120×200mm · 20mm Optical Cast Acrylic + Walnut',
    img: 'https://images.unsplash.com/photo-1567427017947-545c5f8d16ad?auto=format&fit=crop&w=800&q=80',
  },
  {
    title: 'Control Panel Anodised Fascia',
    division: 'Laser-Cut Work',
    spec: '300×200mm · 2mm Anodised Aluminium · 0.1mm Tolerance',
    img: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
  },
];

export function GalleryPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <span className="font-mono text-xs uppercase tracking-widest text-[#D95D24]">
        Production Archive
      </span>
      <h1 className="mt-2 font-display text-3xl font-bold text-[#181A1D] sm:text-4xl">
        Real Work Gallery
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-[#5C626B]">
        Sample production runs across all six Digital Heroes divisions.
      </p>

      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {GALLERY_ITEMS.map((item) => (
          <div key={item.title} className="border border-[#181A1D]/15 bg-white">
            <img src={item.img} alt={item.title} className="h-56 w-full object-cover" />
            <div className="p-5">
              <span className="font-mono text-[11px] uppercase text-[#D95D24]">{item.division}</span>
              <h3 className="mt-1 font-display text-lg font-bold text-[#181A1D]">{item.title}</h3>
              <p className="mt-2 font-mono text-xs text-[#5C626B]">{item.spec}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
      <span className="font-mono text-xs uppercase tracking-widest text-[#D95D24]">
        About Digital Heroes
      </span>
      <h1 className="mt-2 font-display text-4xl font-bold text-[#181A1D]">
        Six print divisions, one owned pre-press engine.
      </h1>
      <p className="mt-5 text-base leading-relaxed text-[#5C626B]">
        Digital Heroes was engineered to eliminate the friction between custom print buyers and the
        production floor. Instead of opaque quote forms or bloated SKU catalogues, our platform
        models every product parametrically—calculating live pricing by millimeter area, enforcing
        safe print zones in the browser, and automating 300 DPI PDF/PNG output once a customer
        approves their proof.
      </p>
      <div className="mt-10 grid gap-6 sm:grid-cols-2">
        <div className="border border-[#181A1D]/15 bg-white p-6">
          <h3 className="font-display text-lg font-bold">Server-Side Precision</h3>
          <p className="mt-2 text-sm text-[#5C626B]">
            Every approved order unlocks high-resolution PDFs with bleed and crop marks plus
            automated CSV variable-data merging for event organizers.
          </p>
        </div>
        <div className="border border-[#181A1D]/15 bg-white p-6">
          <h3 className="font-display text-lg font-bold">Xero-Ready Accounting</h3>
          <p className="mt-2 text-sm text-[#5C626B]">
            Transactional per-order checkout with VAT-inclusive breakdowns and structured invoice
            records ready for accounting export.
          </p>
        </div>
      </div>
      <div className="mt-8">
        <Link
          to="/catalogue"
          className="inline-block bg-[#D95D24] px-6 py-3 text-sm font-semibold text-white hover:bg-[#BF4E1B]"
        >
          Browse the Catalogue
        </Link>
      </div>
    </div>
  );
}

export function ContactPage() {
  const [sent, setSent] = useState(false);

  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <span className="font-mono text-xs uppercase tracking-widest text-[#D95D24]">
        Pre-Press & Studio Support
      </span>
      <h1 className="mt-2 font-display text-4xl font-bold text-[#181A1D]">Contact Us</h1>

      <div className="mt-8 grid gap-8 md:grid-cols-12">
        <div className="space-y-4 md:col-span-5">
          <div className="border border-[#181A1D]/15 bg-white p-5">
            <div className="flex items-center gap-3 font-medium">
              <Mail className="h-4 w-4 text-[#D95D24]" />
              prepress@digitalheroes.co.in
            </div>
            <div className="mt-3 flex items-center gap-3 font-medium">
              <Phone className="h-4 w-4 text-[#D95D24]" />
              +44 161 555 0192
            </div>
            <div className="mt-3 flex items-center gap-3 font-medium">
              <MapPin className="h-4 w-4 text-[#D95D24]" />
              Unit 7, Industrial Print Works, Manchester
            </div>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSent(true);
          }}
          className="space-y-4 border border-[#181A1D]/15 bg-white p-6 md:col-span-7"
        >
          {sent ? (
            <div className="flex items-center gap-2 text-[#1E3A2F]">
              <CheckCircle2 className="h-5 w-5" />
              Message received by our pre-press team. We respond within 4 business hours.
            </div>
          ) : (
            <>
              <input
                required
                placeholder="Your Name"
                className="w-full border border-[#181A1D]/20 px-3 py-2.5 text-sm outline-none focus:border-[#D95D24]"
              />
              <input
                required
                type="email"
                placeholder="Email Address"
                className="w-full border border-[#181A1D]/20 px-3 py-2.5 text-sm outline-none focus:border-[#D95D24]"
              />
              <textarea
                required
                rows={4}
                placeholder="Tell us about your print job or custom fabrication spec..."
                className="w-full border border-[#181A1D]/20 px-3 py-2.5 text-sm outline-none focus:border-[#D95D24]"
              />
              <button
                type="submit"
                className="bg-[#181A1D] px-6 py-3 text-sm font-semibold text-white hover:bg-[#D95D24]"
              >
                Send Enquiry
              </button>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
