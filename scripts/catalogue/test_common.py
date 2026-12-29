import unittest

from common import (
    clean_barcode,
    clean_image_url,
    clean_size,
    merge_record,
    record_from_parts,
    to_db_row,
)


class CleanTests(unittest.TestCase):
    def test_barcode_accepts_8_to_14_digits(self):
        self.assertEqual(clean_barcode("12345678"), "12345678")
        self.assertEqual(clean_barcode("6001234567890"), "6001234567890")
        self.assertIsNone(clean_barcode("1234567"))
        self.assertIsNone(clean_barcode("123456789012345"))
        self.assertIsNone(clean_barcode("60012A4567890"))

    def test_size_cleaning(self):
        self.assertEqual(clean_size("  500   ml  "), "500 ml")
        self.assertEqual(clean_size("2 L"), "2 L")
        self.assertIsNone(clean_size(""))

    def test_image_url_keeps_http_only(self):
        self.assertEqual(clean_image_url("https://example.com/a.jpg"), "https://example.com/a.jpg")
        self.assertIsNone(clean_image_url("ftp://example.com/a.jpg"))
        self.assertIsNone(clean_image_url("not a url"))

    def test_record_from_parts_skips_bad_barcode(self):
        self.assertIsNone(record_from_parts("abc", "Milk"))
        rec = record_from_parts("6001234567890", "Milk", brand="Clover", size="1 L", image_url="https://x/y.jpg", sources=["off"])
        self.assertEqual(rec["barcode"], "6001234567890")
        self.assertEqual(rec["name"], "Milk")


class MergeTests(unittest.TestCase):
    def test_one_row_per_barcode_and_fill_empty_only(self):
        first = record_from_parts("6001234567890", "Coke", brand="Coca-Cola", sources=["off"])
        second = record_from_parts("6001234567890", "Different name", brand="Other", size="330 ml", sources=["upcdev"])
        merged = merge_record(first, second)
        self.assertEqual(merged["name"], "Coke")
        self.assertEqual(merged["brand"], "Coca-Cola")
        self.assertEqual(merged["size"], "330 ml")
        self.assertEqual(merged["sources"], ["off", "upcdev"])

    def test_merge_skips_bad_barcode(self):
        self.assertIsNone(merge_record(None, {"barcode": "abc", "name": "Milk", "sources": ["off"]}))

    def test_to_db_row_sources_list(self):
        rec = record_from_parts("6001234567890", "Coke", sources=["off", "upcdev"])
        row = to_db_row(rec)
        self.assertEqual(row["sources"], "off,upcdev")
        self.assertEqual(row["barcode"], "6001234567890")


if __name__ == "__main__":
    unittest.main()
