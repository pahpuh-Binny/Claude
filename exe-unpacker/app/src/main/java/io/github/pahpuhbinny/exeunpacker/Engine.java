package io.github.pahpuhbinny.exeunpacker;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Runs the two command-line unpacking programs. */
final class Engine {
    interface Progress { void percent(int value); }

    static final class Cancelled extends IOException {
        Cancelled() { super("Cancelled"); }
    }

    static final class Output {
        final int code;
        final List<String> lines;
        Output(int code, List<String> lines) { this.code = code; this.lines = lines; }
        boolean contains(String text) {
            for (String l : lines) if (l.contains(text)) return true;
            return false;
        }
    }

    private static final int MAX_LINES = 200_000;
    private static final Pattern PERCENT = Pattern.compile("(?<![\\d.])(\\d{1,3})(?:\\.\\d+)?%");

    private final String sevenZip, inno;
    private Process running;
    private boolean cancelled;

    Engine(String sevenZip, String inno) { this.sevenZip = sevenZip; this.inno = inno; }

    Output sevenZip(Progress progress, String... args) throws IOException { return run(sevenZip, progress, args); }
    Output inno(Progress progress, String... args) throws IOException { return run(inno, progress, args); }

    synchronized void cancel() {
        cancelled = true;
        if (running != null) running.destroy();
    }

    synchronized void checkCancelled() throws Cancelled {
        if (cancelled) throw new Cancelled();
    }

    private Output run(String program, Progress progress, String... args) throws IOException {
        List<String> cmd = new ArrayList<>();
        cmd.add(program);
        cmd.addAll(Arrays.asList(args));
        ProcessBuilder pb = new ProcessBuilder(cmd).redirectErrorStream(true)
                // Never wait for an answer to a prompt.
                .redirectInput(new File("/dev/null"));
        Process p;
        synchronized (this) {
            checkCancelled();
            p = running = pb.start();
        }
        List<String> lines = new ArrayList<>();
        try (InputStream in = new BufferedInputStream(p.getInputStream())) {
            // Progress is redrawn in place with \r and \b, so those end a line too.
            ByteArrayOutputStream line = new ByteArrayOutputStream();
            for (int c; (c = in.read()) >= 0; ) {
                if (c == '\n' || c == '\r' || c == '\b') {
                    take(line, lines, progress);
                } else {
                    line.write(c);
                }
            }
            take(line, lines, progress);
        } catch (IOException e) {
            checkCancelled(); // Destroying the process closes its output.
            throw e;
        }
        int code;
        try {
            code = p.waitFor();
        } catch (InterruptedException e) {
            p.destroy();
            throw new Cancelled();
        }
        synchronized (this) { running = null; }
        checkCancelled();
        return new Output(code, lines);
    }

    private static void take(ByteArrayOutputStream buf, List<String> lines, Progress progress) {
        if (buf.size() == 0) return;
        String s = new String(buf.toByteArray(), StandardCharsets.UTF_8);
        buf.reset();
        if (s.trim().isEmpty()) return;
        Matcher m = progress == null ? null : PERCENT.matcher(s);
        if (m != null && m.find()) progress.percent(Math.min(100, Integer.parseInt(m.group(1))));
        else if (lines.size() < MAX_LINES) lines.add(s);
    }
}
