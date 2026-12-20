#!/usr/bin/env python3
"""Pads the ROM and writes the GBA header complement checksum."""
import sys
p = sys.argv[1]
rom = bytearray(open(p, "rb").read())
while len(rom) % 256:
    rom.append(0xFF)
rom[0xBD] = (-(sum(rom[0xA0:0xBD]) + 0x19)) & 0xFF
open(p, "wb").write(rom)
print(f"{p}: {len(rom)} bytes, header checksum 0x{rom[0xBD]:02X}")
