-- Verification script for supabase/cleanup-0-2.sql
-- Run after cleanup-0-2.sql to prove the result can be checked again.

-- ============================================================================
-- Row counts
-- ============================================================================

-- Rows before cleanup should have been 61
SELECT 'Expected rows before: 61' AS verification;

-- Actual rows after cleanup
SELECT 'Actual rows after cleanup: ' || count(*) AS verification
FROM public.products;

-- ============================================================================
-- Deleted rows
-- ============================================================================

-- The two duplicate rows should be deleted
SELECT 'Big corm bites 95411e51 deleted: ' ||
  CASE WHEN NOT EXISTS (SELECT 1 FROM public.products WHERE id = '95411e51') THEN 'yes' ELSE 'no' END AS verification;

SELECT 'Yogi sip 2d87e2f9 deleted: ' ||
  CASE WHEN NOT EXISTS (SELECT 1 FROM public.products WHERE id = '2d87e2f9') THEN 'yes' ELSE 'no' END AS verification;

-- ============================================================================
-- Sizes filled
-- ============================================================================

-- Big corm bites should have size 500g (from the kept duplicate)
SELECT 'Big corm bites size is 500g: ' ||
  CASE WHEN EXISTS (SELECT 1 FROM public.products WHERE id = 'keep-big-corm' AND size = '500g') THEN 'yes' ELSE 'no' END AS verification;

-- Yogi sip should have size 250g (from the kept duplicate)
SELECT 'Yogi sip size is 250g: ' ||
  CASE WHEN EXISTS (SELECT 1 FROM public.products WHERE id = 'keep-yogi' AND size = '250g') THEN 'yes' ELSE 'no' END AS verification;

-- ============================================================================
-- Past-date rows: status stays 'in-stock', shown with 'Expired' label from expiry_date
-- ============================================================================

-- 9 in-stock rows past 2026-12-15 (visible with Expired label from expiry_date)
SELECT '9 in-stock rows past 2026-12-15 with Expired label: ' ||
  CASE WHEN (SELECT count(*) FROM public.products WHERE status = 'in-stock' AND expiry_date <= '2026-12-15') = 9 THEN 'yes' ELSE 'no' END AS verification;

-- ============================================================================
-- Products with no price (should remain)
-- ============================================================================

-- All remaining rows should have price = NULL
SELECT 'All remaining rows have no price: ' ||
  CASE WHEN (SELECT count(*) FROM public.products WHERE price IS NOT NULL) = 0 THEN 'yes' ELSE 'no' END AS verification;

-- ============================================================================
-- Shared barcode pair (should not be deleted)
-- ============================================================================

-- Full cream milk and Super M should both exist with same barcode
SELECT 'Shared barcode 6001299044540 rows retained: ' ||
  CASE WHEN (SELECT count(*) FROM public.products WHERE barcode = '6001299044540') = 2 THEN 'yes' ELSE 'no' END AS verification;

-- ============================================================================
-- Products with no size (for Katlego's review)
-- ============================================================================

-- List products that still have no size
SELECT 'Products with no size remaining:' AS verification;
SELECT id, name, barcode, size
FROM public.products
WHERE size IS NULL
ORDER BY id;