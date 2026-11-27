-- ============================================================================
-- Digital Heroes Level 2 — Web-to-Print Platform
-- Migration 003: Initial Seed Data (Roles, 6 Divisions, Products, Options, Rules)
-- ============================================================================

INSERT INTO roles (name, description) VALUES
  ('customer', 'Registered storefront customer'),
  ('admin', 'Platform administrator with full access'),
  ('production_staff', 'Internal production operator')
ON CONFLICT (name) DO NOTHING;

-- 6 Product Divisions
INSERT INTO product_categories (slug, name, division_code, tagline, description, sort_order) VALUES
  ('labels-stickers', 'Labels & Stickers', 'DIV-01', 'Weatherproof die-cut vinyl & roll labels', 'Custom-sized industrial vinyl stickers, product labels, and tamper-evident decals with UV laminate.', 1),
  ('race-event-numbers', 'Race & Event Numbers', 'DIV-02', 'Tear-proof Tyvek bibs & variable-data numbering', 'High-visibility marathon bibs, cycling numbers, and event passes with automated CSV variable-data merge.', 2),
  ('mtb-boards', 'MTB Boards', 'DIV-03', 'Rigid enduro & downhill number plates', 'Impact-resistant polypropylene mountain bike handlebar number boards with zip-tie slots and custom sponsor zones.', 3),
  ('stamps', 'Stamps', 'DIV-04', 'Self-inking & heavy-duty industrial stamps', 'Precision laser-engraved rubber dies mounted in ergonomic self-inking housings or classic wooden blocks.', 4),
  ('trophies', 'Trophies', 'DIV-05', 'Engraved acrylic, timber & anodised awards', 'Architectural event trophies and podium plaques crafted from cast acrylic, walnut timber, and brushed aluminium.', 5),
  ('laser-cut-work', 'Laser-Cut Work', 'DIV-06', 'Precision CNC & CO2 laser-cut fabrication', 'Custom signage, stencils, control panels, and architectural lettering cut to 0.1mm tolerance.', 6)
ON CONFLICT (slug) DO NOTHING;
