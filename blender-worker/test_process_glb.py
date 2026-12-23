import struct
import tempfile
import unittest
from pathlib import Path
from process_glb import GLB_MAGIC, validate_glb

class GlbValidationTests(unittest.TestCase):
    def write_glb(self, folder):
        path = Path(folder) / "fixture.glb"
        payload = b"{}"
        total = 12 + 8 + len(payload)
        path.write_bytes(struct.pack("<III", GLB_MAGIC, 2, total) +
                         struct.pack("<II", len(payload), 0x4E4F534A) + payload)
        return path

    def test_accepts_glb_v2_header(self):
        with tempfile.TemporaryDirectory() as folder:
            self.assertEqual(validate_glb(self.write_glb(folder))["version"], 2)

    def test_rejects_wrong_magic(self):
        with tempfile.TemporaryDirectory() as folder:
            path = self.write_glb(folder)
            data = bytearray(path.read_bytes())
            data[0:4] = b"NOPE"
            path.write_bytes(data)
            with self.assertRaises(ValueError):
                validate_glb(path)

    def test_rejects_declared_length_mismatch(self):
        with tempfile.TemporaryDirectory() as folder:
            path = self.write_glb(folder)
            data = bytearray(path.read_bytes())
            struct.pack_into("<I", data, 8, len(data) + 1)
            path.write_bytes(data)
            with self.assertRaises(ValueError):
                validate_glb(path)

if __name__ == "__main__":
    unittest.main()
