#ifndef GBA_H
#define GBA_H

typedef unsigned char u8;
typedef unsigned short u16;
typedef unsigned int u32;
typedef signed char s8;
typedef signed short s16;
typedef signed int s32;
typedef signed long long s64;

#ifdef WEB
// Browser build: the hardware is plain memory that the page's script reads (screen, sound) and
// writes (buttons). Register addresses keep their low bits as offsets into g_io.
extern u8 g_io[0x400];
extern u16 g_vram[0xA000];
extern u16 g_pal[256];
extern u8 g_sram[0x8000];
#define REG16(a) (*(volatile u16 *)(g_io + ((a) & 0x3FF)))
#define REG32(a) (*(volatile u32 *)(g_io + ((a) & 0x3FF)))
#else
#define REG16(a) (*(volatile u16 *)(a))
#define REG32(a) (*(volatile u32 *)(a))
#endif

#define REG_DISPCNT   REG16(0x04000000)
#define REG_DISPSTAT  REG16(0x04000004)
#define REG_VCOUNT    REG16(0x04000006)
#define REG_BG2CNT    REG16(0x0400000C)
#define REG_BG2PA     REG16(0x04000020)
#define REG_BG2PB     REG16(0x04000022)
#define REG_BG2PC     REG16(0x04000024)
#define REG_BG2PD     REG16(0x04000026)
#define REG_BG2X      REG32(0x04000028)
#define REG_BG2Y      REG32(0x0400002C)
#define REG_MOSAIC    REG16(0x0400004C)
#define REG_BLDCNT    REG16(0x04000050)
#define REG_BLDY      REG16(0x04000054)

#define REG_SND1SWEEP REG16(0x04000060)
#define REG_SND1CNT   REG16(0x04000062)
#define REG_SND1FREQ  REG16(0x04000064)
#define REG_SND2CNT   REG16(0x04000068)
#define REG_SND2FREQ  REG16(0x0400006C)
#define REG_SND3SEL   REG16(0x04000070)
#define REG_SND3CNT   REG16(0x04000072)
#define REG_SND3FREQ  REG16(0x04000074)
#define REG_SND4CNT   REG16(0x04000078)
#define REG_SND4FREQ  REG16(0x0400007C)
#define REG_SNDDMGCNT REG16(0x04000080)
#define REG_SNDDSCNT  REG16(0x04000082)
#define REG_SNDSTAT   REG16(0x04000084)
#define REG_SNDBIAS   REG16(0x04000088)
#define WAVE_RAM      (&REG32(0x04000090))

#define REG_DMA3SAD   REG32(0x040000D4)
#define REG_DMA3DAD   REG32(0x040000D8)
#define REG_DMA3CNT   REG32(0x040000DC)

#define REG_KEYINPUT  REG16(0x04000130)
#define REG_IE        REG16(0x04000200)
#define REG_IF        REG16(0x04000202)
#define REG_WAITCNT   REG16(0x04000204)
#define REG_IME       REG16(0x04000208)

#ifdef WEB
#define PAL_BG   ((volatile u16 *)g_pal)
#define VRAM     ((volatile u16 *)g_vram)
#define SRAM     ((volatile u8 *)g_sram)
#else
#define PAL_BG   ((volatile u16 *)0x05000000)
#define VRAM     ((volatile u16 *)0x06000000)
#define SRAM     ((volatile u8 *)0x0E000000)
#endif

#define KEY_A      0x0001
#define KEY_B      0x0002
#define KEY_SELECT 0x0004
#define KEY_START  0x0008
#define KEY_RIGHT  0x0010
#define KEY_LEFT   0x0020
#define KEY_UP     0x0040
#define KEY_DOWN   0x0080
#define KEY_R      0x0100
#define KEY_L      0x0200
#define KEY_DPAD   0x00F0
#define KEY_ANY    0x03FF

#ifdef WEB
#define LC
#define EWRAM_BSS
static inline void vblank_wait(void) {}
#else
#define LC __attribute__((long_call))
#define EWRAM_BSS __attribute__((section(".ewram")))
static inline void vblank_wait(void) {
    __asm__ volatile("swi 0x05" ::: "r0", "r1", "r2", "r3", "memory");
}
#endif

// 32-bit DMA3 copy (ctl as written to DMA3CNT: count | 0x84000000, or 0x85000000 for a fixed source).
static inline void dma3(const volatile void *src, void *dst, u32 ctl) {
#ifdef WEB
    const volatile u32 *s = (const volatile u32 *)src;
    u32 *d = (u32 *)dst;
    int fixed = ((ctl >> 23) & 3) == 2;
    for (u32 n = ctl & 0xFFFF; n; n--) { *d++ = *s; if (!fixed) s++; }
#else
    REG_DMA3SAD = (u32)src;
    REG_DMA3DAD = (u32)dst;
    REG_DMA3CNT = ctl;
#endif
}

#endif
