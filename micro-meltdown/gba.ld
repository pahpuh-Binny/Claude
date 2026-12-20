/* Linker script for MICRO MELTDOWN (GBA cartridge, no devkitPro needed) */
OUTPUT_FORMAT("elf32-littlearm", "elf32-bigarm", "elf32-littlearm")
OUTPUT_ARCH(arm)
ENTRY(_start)

MEMORY {
  rom   : ORIGIN = 0x08000000, LENGTH = 32M
  iwram : ORIGIN = 0x03000000, LENGTH = 0x7E00
  ewram : ORIGIN = 0x02000000, LENGTH = 256K
}

SECTIONS {
  .text : {
    KEEP(*(.crt0))
    EXCLUDE_FILE(*_iwram.o) *(.text .text.*)
    *(.glue_7 .glue_7t .vfp11_veneer .v4_bx)
    . = ALIGN(4);
  } > rom

  .rodata : {
    *(.rodata .rodata.*)
    . = ALIGN(4);
  } > rom

  .ARM.exidx : { *(.ARM.exidx* .gnu.linkonce.armexidx.*) } > rom

  .iwram : {
    . = ALIGN(4);
    __iwram_start = .;
    *(.iwram .iwram.*)
    *_iwram.o(.text .text.*)
    . = ALIGN(4);
    __iwram_end = .;
  } > iwram AT > rom
  __iwram_lma = LOADADDR(.iwram);

  .data : {
    . = ALIGN(4);
    __data_start = .;
    *(.data .data.*)
    . = ALIGN(4);
    __data_end = .;
  } > iwram AT > rom
  __data_lma = LOADADDR(.data);

  .bss (NOLOAD) : {
    . = ALIGN(4);
    __bss_start = .;
    *(.bss .bss.* COMMON)
    . = ALIGN(4);
    __bss_end = .;
  } > iwram

  .ewram (NOLOAD) : {
    . = ALIGN(4);
    __ewram_start = .;
    *(.ewram .ewram.*)
    . = ALIGN(4);
    __ewram_end = .;
  } > ewram

  __rom_end = LOADADDR(.data) + SIZEOF(.data);
}
