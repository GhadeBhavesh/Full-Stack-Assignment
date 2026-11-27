-- ============================================================================
-- Digital Heroes Level 2 — Web-to-Print Platform
-- Migration 002: Row Level Security (RLS) Policies & Helper Functions
-- ============================================================================

-- Helper: Check if current authenticated user is an admin or production_staff
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role_name IN ('admin', 'production_staff')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- Enable RLS on all tables
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE pricing_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE designs ENABLE ROW LEVEL SECURITY;
ALTER TABLE design_elements ENABLE ROW LEVEL SECURITY;
ALTER TABLE artwork_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE proof_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE proof_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE revision_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE csv_merge_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE csv_merge_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- PUBLIC READ CATALOGUE POLICIES
CREATE POLICY "Public read categories" ON product_categories FOR SELECT USING (is_active = TRUE OR public.is_admin());
CREATE POLICY "Public read products" ON products FOR SELECT USING (is_active = TRUE OR public.is_admin());
CREATE POLICY "Public read product options" ON product_options FOR SELECT USING (TRUE);
CREATE POLICY "Public read pricing rules" ON pricing_rules FOR SELECT USING (is_active = TRUE OR public.is_admin());
CREATE POLICY "Public read templates" ON product_templates FOR SELECT USING (is_active = TRUE OR public.is_admin());
CREATE POLICY "Public read roles" ON roles FOR SELECT USING (TRUE);

-- ADMIN WRITE CATALOGUE POLICIES
CREATE POLICY "Admin manage categories" ON product_categories FOR ALL USING (public.is_admin());
CREATE POLICY "Admin manage products" ON products FOR ALL USING (public.is_admin());
CREATE POLICY "Admin manage product options" ON product_options FOR ALL USING (public.is_admin());
CREATE POLICY "Admin manage pricing rules" ON pricing_rules FOR ALL USING (public.is_admin());
CREATE POLICY "Admin manage templates" ON product_templates FOR ALL USING (public.is_admin());

-- PROFILES
CREATE POLICY "Users read own profile" ON profiles FOR SELECT USING (auth.uid() = id OR public.is_admin());
CREATE POLICY "Users update own profile" ON profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY "Admin manage profiles" ON profiles FOR ALL USING (public.is_admin());

-- DESIGNS & ELEMENTS
CREATE POLICY "Users manage own designs" ON designs FOR ALL USING (auth.uid() = customer_id OR public.is_admin());
CREATE POLICY "Users manage own design elements" ON design_elements FOR ALL USING (
  EXISTS (SELECT 1 FROM designs d WHERE d.id = design_elements.design_id AND (d.customer_id = auth.uid() OR public.is_admin()))
);

-- ARTWORK FILES
CREATE POLICY "Users manage own artwork" ON artwork_files FOR ALL USING (auth.uid() = customer_id OR public.is_admin());

-- CARTS & CART ITEMS
CREATE POLICY "Users manage own cart" ON carts FOR ALL USING (auth.uid() = customer_id OR public.is_admin());
CREATE POLICY "Users manage own cart items" ON cart_items FOR ALL USING (
  EXISTS (SELECT 1 FROM carts c WHERE c.id = cart_items.cart_id AND (c.customer_id = auth.uid() OR public.is_admin()))
);

-- ORDERS & ORDER ITEMS
CREATE POLICY "Customers read own orders" ON orders FOR SELECT USING (auth.uid() = customer_id OR public.is_admin());
CREATE POLICY "Customers create own orders" ON orders FOR INSERT WITH CHECK (auth.uid() = customer_id);
CREATE POLICY "Admin manage all orders" ON orders FOR ALL USING (public.is_admin());

CREATE POLICY "Customers read own order items" ON order_items FOR SELECT USING (
  EXISTS (SELECT 1 FROM orders o WHERE o.id = order_items.order_id AND (o.customer_id = auth.uid() OR public.is_admin()))
);
CREATE POLICY "Admin manage order items" ON order_items FOR ALL USING (public.is_admin());

-- PROOFS, VERSIONS, APPROVALS, REVISIONS
CREATE POLICY "Customers read own proofs" ON proofs FOR SELECT USING (
  EXISTS (SELECT 1 FROM orders o WHERE o.id = proofs.order_id AND (o.customer_id = auth.uid() OR public.is_admin()))
);
CREATE POLICY "Admin manage proofs" ON proofs FOR ALL USING (public.is_admin());

CREATE POLICY "Customers read own proof versions" ON proof_versions FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM proofs p JOIN orders o ON o.id = p.order_id
    WHERE p.id = proof_versions.proof_id AND (o.customer_id = auth.uid() OR public.is_admin())
  )
);
CREATE POLICY "Admin manage proof versions" ON proof_versions FOR ALL USING (public.is_admin());

CREATE POLICY "Customers approve own proofs" ON proof_approvals FOR INSERT WITH CHECK (auth.uid() = approved_by);
CREATE POLICY "Customers read own approvals" ON proof_approvals FOR SELECT USING (auth.uid() = approved_by OR public.is_admin());

CREATE POLICY "Customers request revisions" ON revision_requests FOR INSERT WITH CHECK (auth.uid() = requested_by);
CREATE POLICY "Customers read own revisions" ON revision_requests FOR SELECT USING (auth.uid() = requested_by OR public.is_admin());
CREATE POLICY "Admin manage revisions" ON revision_requests FOR ALL USING (public.is_admin());

-- PAYMENTS
CREATE POLICY "Customers read own payments" ON payments FOR SELECT USING (auth.uid() = customer_id OR public.is_admin());
CREATE POLICY "Admin manage payments" ON payments FOR ALL USING (public.is_admin());

-- PRODUCTION JOBS & PRODUCTION FILES (STRICTLY ADMIN/PRODUCTION ONLY — NEVER CUSTOMER)
CREATE POLICY "Admin only production jobs" ON production_jobs FOR ALL USING (public.is_admin());
CREATE POLICY "Admin only production files" ON production_files FOR ALL USING (public.is_admin());

-- CSV MERGE
CREATE POLICY "Users manage own csv jobs" ON csv_merge_jobs FOR ALL USING (auth.uid() = customer_id OR public.is_admin());
CREATE POLICY "Users read own csv results" ON csv_merge_results FOR SELECT USING (
  EXISTS (SELECT 1 FROM csv_merge_jobs j WHERE j.id = csv_merge_results.job_id AND (j.customer_id = auth.uid() OR public.is_admin()))
);

-- NOTIFICATIONS & AUDIT LOGS
CREATE POLICY "Users manage own notifications" ON notifications FOR ALL USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "Admin read audit logs" ON audit_logs FOR SELECT USING (public.is_admin());
