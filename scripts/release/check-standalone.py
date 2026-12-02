"""Check that an ARM64 distribution can start without a Metro development server."""
import sys
from zipfile import ZipFile


with ZipFile(sys.argv[1]) as apk:
    with apk.open("assets/index.android.bundle") as bundle:
        if bundle.read(8) != bytes.fromhex("c61fbc03c103191f"):
            sys.exit("Missing Hermes bytecode in the standalone Android bundle")
    libraries = {p for p in apk.namelist() if p.startswith("lib/") and p.endswith(".so")}
    if {p.split("/")[1] for p in libraries} != {"arm64-v8a"}:
        sys.exit("Unexpected APK architectures")
    for name in ["libreactnative.so", "libhermesvm.so"]:
        if "lib/arm64-v8a/" + name not in libraries:
            sys.exit(f"Missing ARM64 runtime library {name}")
