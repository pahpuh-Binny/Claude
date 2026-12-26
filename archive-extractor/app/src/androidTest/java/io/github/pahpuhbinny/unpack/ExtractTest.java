package io.github.pahpuhbinny.unpack;

import static org.junit.Assert.*;

import android.content.Context;
import android.os.ParcelFileDescriptor;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.Timeout;
import org.junit.runner.RunWith;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.channels.WritableByteChannel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import java.util.TreeMap;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** Extracts archives made by the real zip, 7z, rar and tar tools. */
@RunWith(AndroidJUnit4.class)
public class ExtractTest {
    private static final String NUMBERS = "docs/numbers.txt";

    @Rule public final Timeout timeout = Timeout.seconds(60);

    private final Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
    private Path out;

    private Extractor.Result extract(String asset, String password, Set<Integer> wanted, boolean cancel)
            throws IOException {
        File in = new File(app.getCacheDir(), asset);
        try (InputStream s = InstrumentationRegistry.getInstrumentation().getContext().getAssets().open(asset + ".fixture")) {
            Files.copy(s, in.toPath(), java.nio.file.StandardCopyOption.REPLACE_EXISTING);
        }
        out = Files.createTempDirectory(app.getCacheDir().toPath(), "out");
        Extractor.Sink sink = new Extractor.Sink() {
            @Override
            public void folder(List<String> path) throws IOException {
                Files.createDirectories(out.resolve(String.join("/", path)));
            }

            @Override
            public Extractor.Output file(List<String> path) throws IOException {
                Path p = out.resolve(String.join("/", path));
                Files.createDirectories(p.getParent());
                FileOutputStream f = new FileOutputStream(p.toFile());
                return new Extractor.Output() {
                    @Override
                    public WritableByteChannel channel() {
                        return f.getChannel();
                    }

                    @Override
                    public void close() throws IOException {
                        f.close();
                    }

                    @Override
                    public void delete() {
                        p.toFile().delete();
                    }
                };
            }
        };
        Extractor.Progress progress = new Extractor.Progress() {
            @Override
            public void update(String file, float fraction) {
                assertTrue(fraction >= 0 && fraction <= 1);
            }

            @Override
            public boolean cancelled() {
                return cancel;
            }
        };
        try (ParcelFileDescriptor fd = ParcelFileDescriptor.open(in, ParcelFileDescriptor.MODE_READ_ONLY);
                ArchiveReader reader = new ArchiveReader(fd.getFileDescriptor(), fd.getFd(), asset, password)) {
            return Extractor.run(reader, wanted, sink, progress);
        }
    }

    private TreeMap<String, Long> files() throws IOException {
        try (Stream<Path> s = Files.walk(out)) {
            return s.filter(Files::isRegularFile).collect(Collectors.toMap(
                    p -> out.relativize(p).toString(), p -> p.toFile().length(), (a, b) -> a, TreeMap::new));
        }
    }

    private void assertComplete(String asset, String password) throws IOException {
        Extractor.Result r = extract(asset, password, null, false);
        assertEquals(asset, List.of(), r.problems);
        assertEquals(asset, "{docs/deep/random.bin=300000, docs/deep/ünïcode ☃.txt=7, docs/numbers.txt=348894, "
                + "docs/zero.txt=0, readme.txt=12}", files().toString());
        assertEquals(asset, 5, r.files);
        List<String> lines = Files.readAllLines(out.resolve(NUMBERS));
        for (int i = 0; i < 60000; i++) assertEquals(String.valueOf(i + 1), lines.get(i));
    }

    @Test public void zip() throws IOException { assertComplete("plain.zip", null); }
    @Test public void zipCrypto() throws IOException { assertComplete("zipcrypto.zip", "secret"); }
    @Test public void zipAes() throws IOException { assertComplete("aes.zip", "secret"); }
    @Test public void sevenZip() throws IOException { assertComplete("solid.7z", null); }
    @Test public void rar5() throws IOException { assertComplete("five.rar", null); }
    @Test public void tarGz() throws IOException { assertComplete("t.tar.gz", null); }
    @Test public void tarXz() throws IOException { assertComplete("t.tar.xz", null); }
    @Test public void tarBz2() throws IOException { assertComplete("t.tar.bz2", null); }
    @Test public void tarZst() throws IOException { assertComplete("t.tar.zst", null); }

    @Test
    public void singleCompressedFile() throws IOException {
        Extractor.Result r = extract("numbers.txt.gz", null, null, false);
        assertEquals(List.of(), r.problems);
        assertEquals("{numbers.txt=348894}", files().toString());
    }

    @Test
    public void onlySelected() throws IOException {
        for (String asset : new String[] {"plain.zip", "solid.7z", "five.rar"}) {
            Extractor.Result r = extract(asset, null, Set.of(indexOf(asset, NUMBERS)), false);
            assertEquals(List.of(), r.problems);
            assertEquals(asset, "{docs/numbers.txt=348894}", files().toString());
        }
    }

    private int indexOf(String asset, String path) throws IOException {
        extract(asset, null, Set.of(), false);
        File in = new File(app.getCacheDir(), asset);
        try (ParcelFileDescriptor fd = ParcelFileDescriptor.open(in, ParcelFileDescriptor.MODE_READ_ONLY);
                ArchiveReader reader = new ArchiveReader(fd.getFileDescriptor(), fd.getFd(), asset, null)) {
            for (int i = 0; reader.next(); i++) if (reader.path.equals(path)) return i;
        }
        throw new AssertionError(path);
    }

    @Test
    public void missingOrWrongPassword() throws IOException {
        for (String asset : new String[] {"aes.zip", "zipcrypto.zip"}) {
            for (String password : new String[] {null, "wrong"}) {
                Extractor.Result r = extract(asset, password, Set.of(indexOf(asset, NUMBERS)), false);
                assertTrue(asset + password + r.problems, r.passwordNeeded);
                assertEquals("{}", files().toString());
            }
            // The archive lists its folders first; none of them should be left behind.
            assertTrue(extract(asset, "wrong", null, false).passwordNeeded);
            assertEquals(asset, 0, out.toFile().list().length);
        }
    }

    @Test
    public void explainsWhatItCannotOpen() throws IOException {
        assertProblem("encrypted.7z", "encrypted");
        assertProblem("encrypted.rar", "encrypted");
        assertProblem("notarchive.bin", "isn’t an archive");
        assertProblem("fake.gz", "isn’t an archive");
    }

    private void assertProblem(String asset, String expected) throws IOException {
        String problem;
        try {
            Extractor.Result r = extract(asset, null, null, false);
            assertEquals(asset + r.problems, 1, r.problems.size());
            problem = r.problems.get(0);
        } catch (ArchiveError e) {
            problem = e.getMessage();
        }
        assertTrue(asset + ": " + problem, problem.contains(expected));
        assertEquals("{}", files().toString());
    }

    @Test
    public void hostilePathsStayInside() throws IOException {
        Extractor.Result r = extract("evil.tar", null, null, false);
        assertEquals("{abs/olute.txt=1, escape.txt=1, ok/a_b_.txt=1}", files().toString());
        assertEquals(2, r.links);
    }

    @Test
    public void damagedFileIsRemovedAndTheRestKept() throws IOException {
        Extractor.Result r = extract("badcrc.zip", null, null, false);
        assertEquals(r.problems.toString(), 1, r.problems.size());
        assertEquals("{b.txt=4}", files().toString());
    }

    @Test
    public void cutOffArchivesReportAProblem() throws IOException {
        for (String asset : new String[] {"cut.zip", "cut.tar.gz"}) {
            Extractor.Result r = extract(asset, null, null, false);
            assertFalse(asset, r.problems.isEmpty());
            for (long size : files().values()) assertTrue(asset, Set.of(0L, 7L, 12L, 300000L, 348894L).contains(size));
        }
    }

    @Test
    public void cancelLeavesNothing() throws IOException {
        assertTrue(extract("plain.zip", null, null, true).cancelled);
        assertEquals("{}", files().toString());
    }
}
