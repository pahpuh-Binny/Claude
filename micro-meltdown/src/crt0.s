@ MICRO MELTDOWN - cartridge header + startup code
    .section .crt0, "ax", %progbits
    .arm
    .align 2
    .global _start
_start:
    b       rom_start
    .fill   156, 1, 0               @ logo area (run gbafix to fill it for real hardware)
    .ascii  "MICROMELTDWN"          @ game title (12 bytes)
    .ascii  "ZMMZ"                  @ game code
    .ascii  "00"                    @ maker code
    .byte   0x96                    @ fixed value
    .byte   0x00                    @ main unit code
    .byte   0x00                    @ device type
    .fill   7, 1, 0                 @ reserved
    .byte   0x00                    @ software version
    .byte   0x00                    @ header checksum (patched by tools/fixheader.py)
    .byte   0x00, 0x00              @ reserved

rom_start:
    mov     r0, #0x12               @ IRQ mode
    msr     cpsr_c, r0
    ldr     sp, =0x03007FA0
    mov     r0, #0x1F               @ system mode
    msr     cpsr_c, r0
    ldr     sp, =0x03007F00

    ldr     r0, =__iwram_lma        @ copy IWRAM code
    ldr     r1, =__iwram_start
    ldr     r2, =__iwram_end
1:  cmp     r1, r2
    ldrlo   r3, [r0], #4
    strlo   r3, [r1], #4
    blo     1b

    ldr     r0, =__data_lma         @ copy initialised data
    ldr     r1, =__data_start
    ldr     r2, =__data_end
2:  cmp     r1, r2
    ldrlo   r3, [r0], #4
    strlo   r3, [r1], #4
    blo     2b

    mov     r3, #0                  @ clear .bss
    ldr     r1, =__bss_start
    ldr     r2, =__bss_end
3:  cmp     r1, r2
    strlo   r3, [r1], #4
    blo     3b

    ldr     r1, =__ewram_start      @ clear EWRAM variables
    ldr     r2, =__ewram_end
4:  cmp     r1, r2
    strlo   r3, [r1], #4
    blo     4b

    ldr     r0, =irq_handler        @ install interrupt handler
    ldr     r1, =0x03007FFC
    str     r0, [r1]

    ldr     r0, =main
    mov     lr, pc
    bx      r0
5:  b       5b
    .ltorg

    .section .iwram, "ax", %progbits
    .arm
    .align 2
irq_handler:
    mov     r0, #0x04000000
    add     r2, r0, #0x200
    ldr     r1, [r2]                @ IE | (IF << 16)
    and     r1, r1, r1, lsr #16     @ IE & IF
    strh    r1, [r2, #2]            @ acknowledge
    ldr     r2, =0x03007FF8         @ BIOS interrupt flags (for VBlankIntrWait)
    ldrh    r3, [r2]
    orr     r3, r3, r1
    strh    r3, [r2]
    ldr     r2, =g_vblanks          @ count vblanks (frame pacing)
    ldr     r3, [r2]
    add     r3, r3, #1
    str     r3, [r2]
    add     r2, r0, #0x130          @ latch button presses every vblank
    ldrh    r3, [r2]
    mvn     r3, r3
    mov     r2, #0x400
    sub     r2, r2, #1
    and     r3, r3, r2
    ldr     r2, =g_keycur
    ldrh    r1, [r2]
    strh    r3, [r2]
    bic     r1, r3, r1              @ newly pressed = now & ~before
    ldr     r2, =g_keyhits
    ldrh    r3, [r2]
    orr     r3, r3, r1
    strh    r3, [r2]
    bx      lr
    .ltorg
