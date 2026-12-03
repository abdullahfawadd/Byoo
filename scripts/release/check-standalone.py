"""Verify the embedded JS bundle and the native runtimes for phones and emulators."""
import sys
from zipfile import ZipFile


with ZipFile(sys.argv[1]) as apk:
    with apk.open("assets/index.android.bundle") as bundle:
        if bundle.read(8) != bytes.fromhex("c61fbc03c103191f"):
            sys.exit("Missing Hermes bytecode in the standalone Android bundle")
    libraries = {p for p in apk.namelist() if p.startswith("lib/") and p.endswith(".so")}
    architectures = {"arm64-v8a", "x86_64"}
    if {p.split("/")[1] for p in libraries} != architectures:
        sys.exit("Unexpected APK architectures")
    for arch in architectures:
        for name in ["libreactnative.so", "libhermesvm.so"]:
            if f"lib/{arch}/{name}" not in libraries:
                sys.exit(f"Missing {arch} runtime library {name}")
