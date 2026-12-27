package io.github.pahpuhbinny.exeunpacker;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;
import static org.junit.Assume.assumeTrue;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.List;
import java.util.TreeSet;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

/**
 * Runs the real engines on small installers. Set SEVENZIP_BIN and INNOEXTRACT_BIN
 * to computer builds of 7-Zip and innoextract; without them these tests are skipped.
 */
public class UnpackerTest implements Unpacker.Listener {
    @Rule public TemporaryFolder tmp = new TemporaryFolder();
    private Engine engine;
    private File dest;

    @Override public void step(String fileName) {}
    @Override public void percent(int value) {}

    @Before public void setUp() {
        String z = System.getenv("SEVENZIP_BIN"), i = System.getenv("INNOEXTRACT_BIN");
        assumeTrue(z != null && i != null);
        engine = new Engine(z, i);
        dest = new File(tmp.getRoot(), "out/dest");
    }

    private static File fixture(String name) { return new File("src/test/fixtures", name); }

    private Unpacker.Result unpack(File f, String password, boolean nested) throws IOException {
        return new Unpacker(engine, tmp.newFolder(), this).unpack(f, dest, password, nested);
    }

    private String files() throws IOException {
        try (Stream<java.nio.file.Path> s = Files.walk(dest.toPath())) {
            List<String> l = s.filter(Files::isRegularFile)
                    .map(p -> dest.toPath().relativize(p).toString()).collect(Collectors.toList());
            return String.join("\n", new TreeSet<>(l));
        }
    }

    @Test public void msiGetsRealNamesAndFolders() throws IOException {
        Unpacker.Result r = unpack(fixture("demo.msi"), null, true);
        assertEquals(Unpacker.Kind.MSI, r.kind);
        assertEquals("Program Files/Msi Demo/A Long File Name.txt\nProgram Files/Msi Demo/data/more.txt", files());
        assertEquals("[]", r.warnings.toString());
        assertEquals("hello\n", new String(Files.readAllBytes(
                new File(dest, "Program Files/Msi Demo/A Long File Name.txt").toPath())));
    }

    @Test public void msiUsesCabinetNextToIt() throws IOException {
        assertEquals("[]", unpack(fixture("external.msi"), null, true).warnings.toString());
        assertTrue(files().contains("Msi Demo/data/more.txt"));
    }

    @Test public void msiReportsMissingCabinet() throws IOException {
        File alone = new File(tmp.newFolder(), "external.msi");
        Files.copy(fixture("external.msi").toPath(), alone.toPath());
        assertTrue(unpack(alone, null, true).warnings.toString().contains("demo.cab"));
    }

    @Test public void nsisAndTheMsiInside() throws IOException {
        Unpacker.Result r = unpack(fixture("nsis-setup.exe"), null, true);
        assertEquals(Unpacker.Kind.NSIS, r.kind);
        assertEquals("[]", r.warnings.toString());
        assertEquals("data/naïve file.txt\n"
                + "demo files/Program Files/Msi Demo/A Long File Name.txt\n"
                + "demo files/Program Files/Msi Demo/data/more.txt\n"
                + "demo.msi\nreadme.txt", files());
    }

    @Test public void nestedCanBeTurnedOff() throws IOException {
        unpack(fixture("nsis-setup.exe"), null, false);
        assertFalse(files().contains("demo files"));
    }

    @Test public void bundleGetsNamesFromManifest() throws IOException {
        Unpacker.Result r = unpack(fixture("bundle.exe"), null, false);
        assertEquals(Unpacker.Kind.BUNDLE, r.kind);
        assertEquals("[]", r.warnings.toString());
        String all = files();
        // "..\" in the manifest must not climb out of the folder.
        assertTrue(all, all.matches("part\\d/BurnManifest.xml\npart\\d/ui/theme.xml\npart\\d/packages/app.msi"));
    }

    @Test public void plainProgramIsJustPlacedInTheFolder() throws IOException {
        assertEquals(Unpacker.Kind.PROGRAM, unpack(fixture("program.exe"), null, true).kind);
        assertEquals("program.exe", files());
    }

    @Test public void passwordIsAskedForAndUsed() throws IOException {
        assertThrows(Unpacker.PasswordNeeded.class, () -> unpack(fixture("locked.exe"), null, true));
        unpack(fixture("locked.exe"), "secret", true);
        assertTrue(files().contains("pay/readme.txt"));
    }

    @Test public void unknownFileIsRefused() throws IOException {
        File f = tmp.newFile("notes.txt");
        Files.write(f.toPath(), "just text".getBytes());
        assertThrows(IOException.class, () -> unpack(f, null, true));
    }

    @Test public void installersAreRecognisedByName() {
        assertTrue(Unpacker.isInstaller("Setup.EXE"));
        assertTrue(Unpacker.isInstaller("driver.msi"));
        assertFalse(Unpacker.isInstaller("uninstall.exe"));
        assertFalse(Unpacker.isInstaller("App.exe"));
    }

    @Test public void unsafeNamesAreCleaned() {
        assertEquals("", MsiDatabase.safe(".."));
        assertEquals("a_b", MsiDatabase.safe("a/b"));
    }
}
