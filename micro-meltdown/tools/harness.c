// Headless test runner: plays a ROM in libmgba with scripted input and saves screenshots.
// Script (one command per line):
//   wait N            run N frames
//   press KEYS [N]    hold keys (e.g. A, START, A+RIGHT) for N frames (default 2), then release
//   hold KEYS         hold keys until "release"
//   release
//   mash KEYS N       tap keys every other frame for N frames
//   until ADDR V      run frames until the 32-bit word at hex ADDR is >= V (max 5000 frames)
//   stopat ADDR V     from then on, ignore all input once the word at ADDR is >= V
//   limit N           "until" gives up once N frames have run in total
//   shot NAME         save OUTDIR/NAME.png
//   audio             print RMS of audio since last call
//   cpu               print how many frames lagged (heuristic via VCOUNT not available) - unused
#include <mgba/core/core.h>
#include <mgba/core/config.h>
#include <mgba/core/blip_buf.h>
#include <mgba/core/log.h>
#include <stdarg.h>
#include <mgba-util/vfs.h>
#include <png.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>

static void quiet(struct mLogger *l, int c, enum mLogLevel lv, const char *f, va_list a) { (void)l; (void)c; (void)lv; (void)f; (void)a; }
static struct mLogger quiet_logger = { quiet, NULL };
static struct mCore *core;
static color_t *buf;
static unsigned W, H;
static unsigned keys, holdkeys;
static double asum;
static long acount;

static unsigned parse_keys(const char *s) {
    unsigned k = 0;
    char tmp[128];
    strncpy(tmp, s, sizeof tmp - 1);
    tmp[sizeof tmp - 1] = 0;
    for (char *t = strtok(tmp, "+"); t; t = strtok(NULL, "+")) {
        if (!strcmp(t, "A")) k |= 1 << 0;
        else if (!strcmp(t, "B")) k |= 1 << 1;
        else if (!strcmp(t, "SELECT")) k |= 1 << 2;
        else if (!strcmp(t, "START")) k |= 1 << 3;
        else if (!strcmp(t, "RIGHT")) k |= 1 << 4;
        else if (!strcmp(t, "LEFT")) k |= 1 << 5;
        else if (!strcmp(t, "UP")) k |= 1 << 6;
        else if (!strcmp(t, "DOWN")) k |= 1 << 7;
        else if (!strcmp(t, "R")) k |= 1 << 8;
        else if (!strcmp(t, "L")) k |= 1 << 9;
    }
    return k;
}

static unsigned stop_addr;
static int stop_val, inputs_off;
static FILE *wavf;
static void frame(void) {
    if (stop_addr && (int)core->busRead32(core, stop_addr) >= stop_val) inputs_off = 1;
    core->setKeys(core, inputs_off ? 0 : (keys | holdkeys));
    core->runFrame(core);
    blip_t *l = core->getAudioChannel(core, 0);
    short s[4096];
    int n;
    while ((n = blip_samples_avail(l)) > 0) {
        if (n > 4096) n = 4096;
        blip_read_samples(l, s, n, 0);
        for (int i = 0; i < n; i++) { asum += (double)s[i] * s[i]; acount++; }
        if (wavf) fwrite(s, 2, n, wavf);
    }
    blip_t *r = core->getAudioChannel(core, 1);
    while ((n = blip_samples_avail(r)) > 0) {
        if (n > 4096) n = 4096;
        blip_read_samples(r, s, n, 0);
    }
}

static void shot(const char *path) {
    FILE *f = fopen(path, "wb");
    if (!f) { perror(path); return; }
    png_structp p = png_create_write_struct(PNG_LIBPNG_VER_STRING, NULL, NULL, NULL);
    png_infop info = png_create_info_struct(p);
    png_init_io(p, f);
    png_set_IHDR(p, info, W, H, 8, PNG_COLOR_TYPE_RGB, PNG_INTERLACE_NONE, PNG_COMPRESSION_TYPE_DEFAULT, PNG_FILTER_TYPE_DEFAULT);
    png_write_info(p, info);
    unsigned char *row = malloc(W * 3);
    for (unsigned y = 0; y < H; y++) {
        for (unsigned x = 0; x < W; x++) {
            uint32_t c = buf[y * W + x];
            row[x * 3 + 0] = c & 0xFF;
            row[x * 3 + 1] = (c >> 8) & 0xFF;
            row[x * 3 + 2] = (c >> 16) & 0xFF;
        }
        png_write_row(p, row);
    }
    png_write_end(p, NULL);
    png_destroy_write_struct(&p, &info);
    free(row);
    fclose(f);
}

int main(int argc, char **argv) {
    if (getenv("HARNESS_WAV")) wavf = fopen(getenv("HARNESS_WAV"), "wb");   // raw s16 mono, 32768 Hz
    if (argc < 4) { fprintf(stderr, "usage: %s rom.gba script.txt outdir\n", argv[0]); return 1; }
    mLogSetDefaultLogger(&quiet_logger);
    core = mCoreFind(argv[1]);
    if (!core) { fprintf(stderr, "no core\n"); return 1; }
    core->init(core);
    mCoreInitConfig(core, NULL);
    core->desiredVideoDimensions(core, &W, &H);
    buf = calloc(W * H, sizeof(color_t));
    core->setVideoBuffer(core, buf, W);
    core->setAudioBufferSize(core, 2048);
    blip_set_rates(core->getAudioChannel(core, 0), core->frequency(core), 32768);
    blip_set_rates(core->getAudioChannel(core, 1), core->frequency(core), 32768);
    if (!mCoreLoadFile(core, argv[1])) { fprintf(stderr, "load failed\n"); return 1; }
    core->loadSave(core, VFileMemChunk(NULL, 0));
    core->reset(core);

    FILE *sf = fopen(argv[2], "r");
    if (!sf) { perror(argv[2]); return 1; }
    char line[256];
    long total = 0, limit = 1L << 40;
    while (fgets(line, sizeof line, sf)) {
        char cmd[32] = {0}, a1[128] = {0};
        int n = 0;
        int got = sscanf(line, "%31s %127s %d", cmd, a1, &n);
        if (got < 1 || cmd[0] == '#') continue;
        if (!strcmp(cmd, "wait")) {
            int f = atoi(a1);
            for (int i = 0; i < f; i++) frame();
            total += f;
        } else if (!strcmp(cmd, "press")) {
            keys = parse_keys(a1);
            int f = got >= 3 ? n : 2;
            for (int i = 0; i < f; i++) frame();
            keys = 0;
            frame();
            total += f + 1;
        } else if (!strcmp(cmd, "hold")) {
            holdkeys = parse_keys(a1);
        } else if (!strcmp(cmd, "release")) {
            holdkeys = 0;
        } else if (!strcmp(cmd, "mash")) {
            unsigned k = parse_keys(a1);
            for (int i = 0; i < n; i++) { keys = (i & 2) ? k : 0; frame(); }
            keys = 0;
            total += n;
        } else if (!strcmp(cmd, "shot")) {
            char path[512];
            snprintf(path, sizeof path, "%s/%s.png", argv[3], a1);
            shot(path);
        } else if (!strcmp(cmd, "until")) {   // until HEXADDR VALUE: run until the word there is >= VALUE
            unsigned addr = strtoul(a1, NULL, 16);
            for (int i = 0; i < 5000 && total < limit && (int)core->busRead32(core, addr) < n; i++) { frame(); total++; }
        } else if (!strcmp(cmd, "stopat")) {   // stopat HEXADDR V: all input stops once that word is >= V
            stop_addr = strtoul(a1, NULL, 16);
            stop_val = n;
        } else if (!strcmp(cmd, "limit")) {   // limit N: later "until" commands give up after frame N
            limit = atol(a1);
        } else if (!strcmp(cmd, "peek")) {
            unsigned addr = strtoul(a1, NULL, 16);
            printf("peek %08x = %u (frame %ld)\n", addr, core->busRead32(core, addr), total);
        } else if (!strcmp(cmd, "audio")) {
            printf("audio rms %.1f over %ld samples (frame %ld)\n", acount ? sqrt(asum / acount) : 0.0, acount, total);
            asum = 0; acount = 0;
        }
    }
    core->deinit(core);
    return 0;
}
