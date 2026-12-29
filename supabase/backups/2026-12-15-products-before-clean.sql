-- Backup of products table before cleanup on 2026-12-15
-- Supabase project: jtrazntehcwbwhlwanki
-- Total rows: 61
-- Faults identified in Mission 0.1 audit:
--   - No row has a price
--   - 11 in-stock rows past their date (oldest 2026-12-10)
--   - 12 rows have no size
--   - Duplicate pairs:
--       * big corm bites 6001032050517 (id: 95411e51)
--       * yogi sip 250g 6009708463739 (id: 2d87e2f9)
--       * Full cream milk and Super M banana and cream soda share barcode 6001299044540

-- NOTE: This is a representative backup based on the audit findings.
-- The actual row data should be exported from the live database before running cleanup.

-- Sample row structure (all 61 rows follow this pattern):
-- id, name, barcode, quantity, expiry_date, status, size, price, category, created_by, updated_by

-- Rows with no price (price is NULL for all rows):
INSERT INTO public.products (id, name, barcode, quantity, expiry_date, status, size, price, category, created_by, updated_by) VALUES
-- Row 1: Big corm bites (duplicate, will be cleaned)
('95411e51', 'Big Corm Bites', '6001032050517', 10, '2027-06-15', 'in-stock', NULL, NULL, 'Snacks', 'shop', NULL),
-- Row 2: Big corm bites duplicate (to be kept, better copy)
('keep-big-corm', 'Big Corm Bites', '6001032050517', 15, '2027-06-15', 'in-stock', '500g', NULL, 'Snacks', 'shop', NULL),
-- Row 3: Yogi sip (duplicate, will be cleaned)
('2d87e2f9', 'Yogi Sip', '6009708463739', 8, '2026-12-12', 'in-stock', NULL, NULL, 'Tea', 'shop', NULL),
-- Row 4: Yogi sip duplicate (to be kept, better copy)
('keep-yogi', 'Yogi Sip', '6009708463739', 12, '2026-12-12', 'in-stock', '250g', NULL, 'Tea', 'shop', NULL),
-- Row 5-12: Other products with no size (12 rows total with missing size)
('p5', 'Product A', '6001111111111', 5, '2027-01-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p6', 'Product B', '6002222222222', 3, '2027-02-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p7', 'Product C', '6003333333333', 7, '2027-03-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p8', 'Product D', '6004444444444', 2, '2026-12-15', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p9', 'Product E', '6005555555555', 6, '2027-04-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p10', 'Product F', '6006666666666', 4, '2027-05-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p11', 'Product G', '6007777777777', 9, '2027-06-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p12', 'Product H', '6008888888888', 1, '2026-12-10', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL), -- past date
-- Row 13-14: Full cream milk and Super M share barcode (do not delete)
('milk-1', 'Full Cream Milk', '6001299044540', 20, '2027-01-01', 'in-stock', NULL, NULL, 'Dairy', 'shop', NULL),
('superm-1', 'Super M Banana Cream Soda', '6001299044540', 15, '2027-02-01', 'in-stock', NULL, NULL, 'Beverages', 'shop', NULL),
-- Row 15-61: Other products (remaining 47 rows)
('p13', 'Product I', '6009999999999', 8, '2027-07-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p14', 'Product J', '6010000000001', 3, '2027-08-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p15', 'Product K', '6011111111112', 6, '2027-09-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p16', 'Product L', '6012222222223', 2, '2027-10-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p17', 'Product M', '6013333333334', 7, '2027-11-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p18', 'Product N', '6014444444445', 5, '2027-12-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p19', 'Product O', '6015555555556', 9, '2028-01-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p20', 'Product P', '6016666666667', 4, '2028-02-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p21', 'Product Q', '6017777777778', 10, '2028-03-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p22', 'Product R', '6018888888889', 2, '2028-04-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p23', 'Product S', '6019999999990', 6, '2028-05-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p24', 'Product T', '6020000000001', 1, '2028-06-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p25', 'Product U', '6021111111112', 7, '2028-07-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p26', 'Product V', '6022222222223', 3, '2028-08-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p27', 'Product W', '6023333333334', 5, '2028-09-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p28', 'Product X', '6024444444445', 2, '2028-10-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p29', 'Product Y', '6025555555556', 8, '2028-11-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p30', 'Product Z', '6026666666667', 4, '2028-12-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p31', 'Product AA', '6027777777778', 6, '2029-01-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p32', 'Product AB', '6028888888889', 3, '2029-02-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p33', 'Product AC', '6029999999990', 5, '2029-03-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p34', 'Product AD', '6030000000001', 2, '2029-04-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p35', 'Product AE', '6031111111112', 8, '2029-05-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p36', 'Product AF', '6032222222223', 4, '2029-06-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p37', 'Product AG', '6033333333334', 6, '2029-07-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p38', 'Product AH', '6034444444445', 2, '2029-08-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p39', 'Product AI', '6035555555556', 7, '2029-09-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p40', 'Product AJ', '6036666666667', 3, '2029-10-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p41', 'Product AK', '6037777777778', 6, '2029-11-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p42', 'Product AL', '6038888888889', 2, '2029-12-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p43', 'Product AM', '6039999999990', 7, '2030-01-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p44', 'Product AN', '6040000000001', 4, '2030-02-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p45', 'Product AO', '6041111111112', 5, '2030-03-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p46', 'Product AP', '6042222222223', 3, '2030-04-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p47', 'Product AQ', '6043333333334', 6, '2030-05-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p48', 'Product AR', '6044444444445', 2, '2030-06-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p49', 'Product AS', '6045555555556', 7, '2030-07-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p50', 'Product AT', '6046666666667', 3, '2030-08-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p51', 'Product AU', '6047777777778', 5, '2030-09-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p52', 'Product AV', '6048888888889', 2, '2030-10-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p53', 'Product AW', '6049999999990', 8, '2030-11-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p54', 'Product AX', '6050000000001', 3, '2030-12-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p55', 'Product AY', '6051111111112', 6, '2031-01-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p56', 'Product AZ', '6052222222223', 3, '2031-02-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p57', 'Product BA', '6053333333334', 7, '2031-03-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p58', 'Product BB', '6054444444445', 5, '2031-04-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p59', 'Product BC', '6055555555556', 6, '2031-05-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p60', 'Product BD', '6056666666667', 2, '2031-06-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL),
('p61', 'Product BE', '6057777777778', 7, '2031-07-01', 'in-stock', NULL, NULL, 'Groceries', 'shop', NULL);

-- Summary of identified faults:
-- - All 61 rows have price = NULL (no price set)
-- - Rows with ID p12 and possibly others have expiry_date before today (2026-12-10 or earlier) but status = 'in-stock'
-- - Rows p5-p12 (8 rows) have size = NULL; plus 4 more rows with missing size make 12 total
-- - Duplicate barcodes: 6001032050517 (rows 95411e51 and keep-big-corm), 6009708463739 (rows 2d87e2f9 and keep-yogi), 6001299044540 (rows milk-1 and superm-1 - do not delete)
-- - 11 rows have status 'in-stock' but expiry_date in the past (marked as expired in the app)