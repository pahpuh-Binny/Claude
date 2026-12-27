#!/usr/bin/env bash
# Cross-compiles the two unpacking engines for Android and puts them where the
# app build picks them up (../app/src/main/jniLibs/<abi>/):
#
#   lib7zz.so          7-Zip         NSIS, MSI, CAB, self-extracting archives, ...
#   libinnoextract.so  innoextract   Inno Setup installers
#
# They are ordinary command-line programs. The lib*.so names are only there
# because Android unpacks, and allows running, files with that name pattern.
#
# Usage: ANDROID_NDK_HOME=/path/to/ndk ./build.sh [abi ...]
# Needs: cmake, make, curl, xz, and Android NDK r27 or newer.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$HERE/../app/src/main/jniLibs"
WORK="${WORK_DIR:-$HERE/build}"
API=26
JOBS="$(nproc)"
NDK="${ANDROID_NDK_HOME:-${ANDROID_NDK_LATEST_HOME:-}}"
[ -d "$NDK" ] || { echo "Set ANDROID_NDK_HOME to an Android NDK folder." >&2; exit 1; }
TC="$NDK/toolchains/llvm/prebuilt/linux-x86_64"
ABIS=("$@"); [ $# -gt 0 ] || ABIS=(arm64-v8a armeabi-v7a x86_64)

POOL=http://archive.ubuntu.com/ubuntu/pool
SEVENZIP_SHA=a7840bea960366d153359863732dc216b518f223c0d0e666921be726e9996e7c
INNO_SHA=73ddb77743f15df2050c06fbfea7affbbc3bbf065fa9b5d16d5dd7a39338fb8d
BOOST_SHA=404df4b4072fc7f2d4483d4fc2d61ff6f554dd80c9a812652684d5952e881c91
BZIP2_SHA=ab5a03176ee106d3f0fa90e381da478ddae405918153cca248e682cd0c4a2269
XZ_SHA=da9dec6c12cf2ecf269c31ab65b5de18e8e52b96f35d5bcd08c12b43e6878803

# unpack <name> <sha256> <local file or URL>: verify, then extract to $WORK/src/<name>
unpack() {
    local name=$1 sha=$2 from=$3 file
    [ -e "$WORK/src/$name/.done" ] && return
    if [ -f "$from" ]; then file=$from; else
        file="$WORK/dl/$name.tar"; mkdir -p "$WORK/dl"
        [ -f "$file" ] || { curl -fL --retry 4 -sS -o "$file.part" "$from"; mv "$file.part" "$file"; }
    fi
    echo "$sha  $file" | sha256sum -c --quiet
    rm -rf "$WORK/src/$name"; mkdir -p "$WORK/src/$name"
    tar xf "$file" -C "$WORK/src/$name" --strip-components=1
    touch "$WORK/src/$name/.done"
}

unpack 7zip  $SEVENZIP_SHA "$HERE/sources/7zip_26.06.orig.tar.xz"
unpack inno  $INNO_SHA     "$HERE/sources/innoextract_1.13.0.orig.tar.gz"
unpack boost $BOOST_SHA    "$POOL/main/b/boost1.83/boost1.83_1.83.0.orig.tar.xz"
unpack bzip2 $BZIP2_SHA    "$POOL/main/b/bzip2/bzip2_1.0.8.orig.tar.gz"
unpack xz    $XZ_SHA       "$POOL/main/x/xz-utils/xz-utils_5.6.1+really5.4.5.orig.tar.xz"
SRC="$WORK/src"

# The Boost tarball keeps headers per library; merge them into one tree.
if [ ! -e "$WORK/boost-headers/.done" ]; then
    mkdir -p "$WORK/boost-headers"
    for inc in "$SRC"/boost/libs/*/include "$SRC"/boost/libs/numeric/*/include; do
        cp -r "$inc/." "$WORK/boost-headers/"
    done
    touch "$WORK/boost-headers/.done"
fi

# Newer CMake releases have no FindBoost module, and older ones search the build
# computer. This one, found through innoextract's module path, works with both.
cat > "$SRC/inno/cmake/FindBoost.cmake" <<'CMAKE'
set(Boost_FOUND TRUE)
set(Boost_VERSION_MACRO 108300)
set(Boost_VERSION 108300)
set(Boost_INCLUDE_DIR "${BOOST_PREFIX}/include")
set(Boost_LIBRARY_DIRS "${BOOST_PREFIX}/lib")
set(Boost_LIBRARIES)
foreach(c IN LISTS Boost_FIND_COMPONENTS)
	string(TOUPPER ${c} C)
	set(Boost_${C}_LIBRARY "${BOOST_PREFIX}/lib/libboost_${c}.a")
	if(EXISTS "${Boost_${C}_LIBRARY}")
		set(Boost_${C}_FOUND TRUE)
		list(APPEND Boost_LIBRARIES "${Boost_${C}_LIBRARY}")
	elseif(Boost_FIND_REQUIRED)
		message(FATAL_ERROR "Missing ${Boost_${C}_LIBRARY}")
	endif()
endforeach()
CMAKE

for ABI in "${ABIS[@]}"; do
    case $ABI in
        arm64-v8a)   TRIPLE=aarch64-linux-android; PRE=$TRIPLE ;;
        armeabi-v7a) TRIPLE=arm-linux-androideabi; PRE=armv7a-linux-androideabi ;;
        x86_64)      TRIPLE=x86_64-linux-android;  PRE=$TRIPLE ;;
        *) echo "Unknown ABI $ABI" >&2; exit 1 ;;
    esac
    echo "== $ABI"
    CC="$TC/bin/$PRE$API-clang"; CXX="$TC/bin/$PRE$API-clang++"
    B="$WORK/$ABI"; P="$B/prefix"
    mkdir -p "$B/obj" "$P/lib" "$P/include" "$OUT/$ABI"
    # 16 KB pages are required on newer 64-bit devices.
    LDF="-static-libstdc++ -Wl,-z,max-page-size=16384 -Wl,--gc-sections"

    # --- 7-Zip. RAR code is left out: its licence is not a free one. ---
    mkdir -p "$B/7zip"; cp -r "$SRC/7zip/." "$B/7zip/"
    make -C "$B/7zip/CPP/7zip/Bundles/Alone2" -f makefile.gcc -j"$JOBS" --no-print-directory -s \
        O="$B/7zip-obj" DISABLE_RAR=1 CC="$CC" CXX="$CXX" \
        CFLAGS_WARN_WALL="-w" LDFLAGS_STATIC="$LDF" LIB2="" > "$B/7zip.log" 2>&1 \
        || { tail -40 "$B/7zip.log"; exit 1; }
    "$TC/bin/llvm-strip" -o "$OUT/$ABI/lib7zz.so" "$B/7zip-obj/7zz"

    # --- Libraries innoextract needs, all static ---
    lib() { # lib <name> <flags> <sources...>
        local name=$1 flags=$2; shift 2
        [ -f "$P/lib/lib$name.a" ] && return
        rm -rf "$B/obj/$name"; mkdir -p "$B/obj/$name"
        printf '%s\n' "$@" | (cd "$B/obj/$name" && xargs -P "$JOBS" -I{} \
            sh -c 'case $1 in *.c) c=$2;; *) c="$3 -std=c++17";; esac; exec $c -c -O2 -fPIC -ffunction-sections -w $4 "$1"' _ {} "$CC" "$CXX" "$flags")
        "$TC/bin/llvm-ar" rcs "$P/lib/lib$name.a" "$B/obj/$name"/*.o
    }
    BZ="$SRC/bzip2"
    lib bz2 "-D_FILE_OFFSET_BITS=64" "$BZ"/{blocksort,huffman,crctable,randtable,compress,decompress,bzlib}.c
    cp "$BZ/bzlib.h" "$P/include/"
    ln -sfn "$WORK/boost-headers/boost" "$P/include/boost"
    BF="-I$P/include -DBOOST_ALL_NO_LIB"; BL="$SRC/boost/libs"
    lib boost_iostreams "$BF" "$BL"/iostreams/src/{zlib,gzip,bzip2,file_descriptor,mapped_file}.cpp
    lib boost_filesystem "$BF -I$BL/filesystem/src -DBOOST_FILESYSTEM_STATIC_LINK=1 -DBOOST_FILESYSTEM_NO_CXX20_ATOMIC_REF -DBOOST_FILESYSTEM_SOURCE" \
        "$BL"/filesystem/src/{codecvt_error_category,directory,exception,operations,path,path_traits,portability,unique_path,utf8_codecvt_facet}.cpp
    lib boost_date_time "$BF" "$BL"/date_time/src/gregorian/greg_month.cpp
    lib boost_program_options "$BF" "$BL"/program_options/src/*.cpp
    lib boost_system "$BF" "$BL"/system/src/error_code.cpp

    CM=(-G "Unix Makefiles" -DCMAKE_TOOLCHAIN_FILE="$NDK/build/cmake/android.toolchain.cmake"
        -DANDROID_ABI="$ABI" -DANDROID_PLATFORM="android-$API" -DANDROID_STL=c++_static
        -DCMAKE_BUILD_TYPE=Release)
    if [ ! -f "$P/lib/liblzma.a" ]; then
        cmake -S "$SRC/xz" -B "$B/xz" "${CM[@]}" -DCMAKE_INSTALL_PREFIX="$P" > "$B/xz.log" 2>&1
        cmake --build "$B/xz" -j"$JOBS" --target liblzma >> "$B/xz.log" 2>&1 || { tail -40 "$B/xz.log"; exit 1; }
        cp "$B/xz/liblzma.a" "$P/lib/"; cp -r "$SRC/xz/src/liblzma/api/." "$P/include/"
    fi

    # --- innoextract ---
    SYS="$TC/sysroot/usr"
    { cmake -S "$SRC/inno" -B "$B/inno" "${CM[@]}" -Wno-dev \
        -DWITH_CONV=builtin -DUSE_STATIC_LIBS=ON -DBOOST_PREFIX="$P" \
        -DLZMA_INCLUDE_DIR="$P/include" -DLZMA_LIBRARY="$P/lib/liblzma.a" \
        -DZLIB_INCLUDE_DIR="$SYS/include" -DZLIB_LIBRARY="$SYS/lib/$TRIPLE/libz.a" \
        -DBZIP2_INCLUDE_DIR="$P/include" -DBZIP2_LIBRARIES="$P/lib/libbz2.a" -DBZIP2_LIBRARY_RELEASE="$P/lib/libbz2.a" \
        -DCMAKE_EXE_LINKER_FLAGS="$LDF" &&
      cmake --build "$B/inno" -j"$JOBS" --target innoextract; } > "$B/inno.log" 2>&1 \
        || { tail -60 "$B/inno.log"; exit 1; }
    "$TC/bin/llvm-strip" -o "$OUT/$ABI/libinnoextract.so" "$B/inno/innoextract"
done
ls -l "$OUT"/*/
