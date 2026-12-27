#!/usr/bin/env bash
# Regenerates the small test installers. Needs: nsis msitools wixl gcab 7zip
set -euo pipefail
export LC_ALL=C.UTF-8
cd "$(dirname "$0")"; HERE=$PWD; W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; cd "$W"
mkdir -p pay/data; echo hello > pay/readme.txt; echo data > "pay/data/naïve file.txt"
cat > demo.wxs <<'X'
<?xml version="1.0"?><Wix xmlns="http://schemas.microsoft.com/wix/2006/wi"><Product Id="*" Name="MsiDemo" Language="1033" Version="1.0.0" Manufacturer="Demo" UpgradeCode="12345678-1234-1234-1234-123456789012"><Package InstallerVersion="200" Compressed="yes"/><Media Id="1" Cabinet="a.cab" EmbedCab="yes"/><Directory Id="TARGETDIR" Name="SourceDir"><Directory Id="ProgramFilesFolder"><Directory Id="INSTALLDIR" Name="Msi Demo"><Component Id="C1" Guid="12345678-1234-1234-1234-123456789013"><File Id="filABC" Name="A Long File Name.txt" Source="pay/readme.txt" KeyPath="yes"/></Component><Directory Id="D2" Name="data"><Component Id="C2" Guid="12345678-1234-1234-1234-123456789014"><File Id="filGHI" Name="more.txt" Source="pay/data/naïve file.txt" KeyPath="yes"/></Component></Directory></Directory></Directory></Directory><Feature Id="F" Level="1"><ComponentRef Id="C1"/><ComponentRef Id="C2"/></Feature></Product></Wix>
X
wixl -o demo.msi demo.wxs
# External cabinet: same package with demo.cab next to it.
sed 's/Cabinet="a.cab" EmbedCab="yes"/Cabinet="demo.cab" EmbedCab="no"/' demo.wxs > ext.wxs; wixl -o external.msi ext.wxs
mkdir c; cp pay/readme.txt c/filABC; cp pay/data/*.txt c/filGHI; (cd c; gcab -c ../demo.cab filABC filGHI)
printf 'Name P\nOutFile plain.exe\nSection\nSectionEnd\n' > plain.nsi; makensis -V1 plain.nsi
cat > nsis.nsi <<'X'
Unicode true
Name Demo
OutFile nsis-setup.exe
InstallDir "$PROGRAMFILES\Demo"
Section
SetOutPath $INSTDIR
File pay/readme.txt
File demo.msi
SetOutPath $INSTDIR\data
File "pay/data/naïve file.txt"
SectionEnd
X
makensis -V1 nsis.nsi
# A program with no payload: the NSIS stub without its overlay.
python3 - plain.exe program.exe <<'X'
import struct,sys
d=open(sys.argv[1],'rb').read(); pe=struct.unpack_from('<I',d,60)[0]
n,=struct.unpack_from('<H',d,pe+6); o,=struct.unpack_from('<H',d,pe+20)
end=max(sum(struct.unpack_from('<II',d,pe+24+o+40*i+16)) for i in range(n))
open(sys.argv[2],'wb').write(d[:end])
X
# Shaped like a WiX Burn bundle: a manifest cabinet, then a payload cabinet.
mkdir b; echo '<BurnManifest xmlns="x"><UX><Payload Id="u" FilePath="ui\theme.xml" SourcePath="u0"/></UX><Payload Id="p" FilePath="..\packages\app.msi" Packaging="embedded" SourcePath="a0"/></BurnManifest>' > b/0
echo theme > b/u0; cp demo.msi b/a0
(cd b; gcab -c ../ux.cab 0 u0; gcab -c ../pl.cab a0); cat program.exe ux.cab pl.cab > bundle.exe
7zz a -bd -psecret -mhe=on enc.7z pay > /dev/null; cat program.exe enc.7z > locked.exe
cp demo.msi external.msi demo.cab program.exe nsis-setup.exe bundle.exe locked.exe "$HERE/"
