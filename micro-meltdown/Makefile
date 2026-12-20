# MICRO MELTDOWN - builds with the stock Ubuntu/Debian gcc-arm-none-eabi (no devkitPro needed)
BUILD   ?= build
TARGET  ?= micro-meltdown.gba
CC      := arm-none-eabi-gcc
OBJCOPY := arm-none-eabi-objcopy
ARCH    := -mcpu=arm7tdmi -mtune=arm7tdmi -mthumb-interwork
COMMON  := $(ARCH) -O2 -Wall -Wno-unused-parameter -ffreestanding -fno-strict-aliasing \
           -fno-tree-loop-distribute-patterns -fomit-frame-pointer -std=gnu11 -Isrc -Ibuild
CFLAGS  := $(COMMON) $(EXTRA) -mthumb
IWFLAGS := $(COMMON) $(EXTRA) -marm -mlong-calls
LDFLAGS := $(ARCH) -mthumb -nostartfiles -nostdlib -T gba.ld -Wl,-Map,$(BUILD)/game.map,--no-warn-rwx-segments

SRC     := $(wildcard src/*.c)
IWSRC   := $(filter %_iwram.c,$(SRC))
THSRC   := $(filter-out %_iwram.c,$(SRC))
OBJ     := $(BUILD)/crt0.o $(BUILD)/assets.o $(THSRC:src/%.c=$(BUILD)/%.o) $(IWSRC:src/%.c=$(BUILD)/%.o)

all: $(TARGET)

build/assets.c build/assets.h: tools/gen_assets.py
	@mkdir -p build
	python3 tools/gen_assets.py build

$(BUILD)/crt0.o: src/crt0.s
	@mkdir -p $(BUILD)
	$(CC) $(ARCH) -c $< -o $@

$(BUILD)/assets.o: build/assets.c build/assets.h
	$(CC) $(CFLAGS) -c $< -o $@

$(BUILD)/%_iwram.o: src/%_iwram.c src/*.h build/assets.h
	$(CC) $(IWFLAGS) -c $< -o $@

$(BUILD)/%.o: src/%.c src/*.h build/assets.h
	@mkdir -p $(BUILD)
	$(CC) $(CFLAGS) -c $< -o $@

$(BUILD)/game.elf: $(OBJ) gba.ld
	$(CC) $(LDFLAGS) $(OBJ) -lgcc -o $@

$(TARGET): $(BUILD)/game.elf tools/fixheader.py
	$(OBJCOPY) -O binary $< $@
	python3 tools/fixheader.py $@

debug:
	$(MAKE) BUILD=build/dbg EXTRA="-DDEBUG_UNLOCK -DDEBUG_LAG" TARGET=build/debug.gba

clean:
	rm -rf build $(TARGET)

.PHONY: all clean debug
