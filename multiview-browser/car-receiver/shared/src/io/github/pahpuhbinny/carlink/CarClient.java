package io.github.pahpuhbinny.carlink;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.List;

/**
 * Talks to Multiview's car-sharing server on the phone. Used by the car receiver app, and by
 * the phone app's tests to check the two sides agree. Plain Java (no Android classes) and only
 * uses things that exist on Android 4.2.
 *
 * Flow: hello() to check it's a Multiview phone, pair(pin) to get a token, then state() every
 * few seconds, videoUrl(id) for the player, report(...) to tell the phone what's playing.
 */
public final class CarClient {

    public static final int DEFAULT_PORT = 8765;
    public static final int PROTOCOL = 1;

    /** One shared video. */
    public static final class Item {
        public String id = "";
        public String title = "";
        public String mime = "video/mp4";
        public long durationMs;
        public long size = -1;
        public int width;
        public int height;
        public boolean thumb;
    }

    /** A remote-control command from the phone. [seq] goes up with each new one. */
    public static final class Command {
        public long seq;
        public String action = "";
        public long arg;
    }

    public static final class State {
        public long rev;
        public String name = "";
        /** The video the phone wants playing now ("" for none). */
        public String current = "";
        public final List<Item> items = new ArrayList<Item>();
        public Command cmd = new Command();
    }

    public static final class Hello {
        public String app = "";
        public String name = "";
        public int version;
    }

    /** The phone said no. [status] is the HTTP status; [retryMs] is set when too many wrong PINs were tried. */
    public static final class ApiException extends IOException {
        public final int status;
        public final long retryMs;

        public ApiException(int status, String message, long retryMs) {
            super(message);
            this.status = status;
            this.retryMs = retryMs;
        }
    }

    private final String host;
    private final int port;
    private String token;
    private int timeoutMs = 6000;

    public CarClient(String host, int port, String token) {
        this.host = host;
        this.port = port;
        this.token = token == null ? "" : token;
    }

    public String token() {
        return token;
    }

    public void setTimeoutMs(int ms) {
        timeoutMs = ms;
    }

    private URL url(String path) throws IOException {
        String h = host.indexOf(':') >= 0 && !host.startsWith("[") ? "[" + host + "]" : host;
        return new URL("http://" + h + ":" + port + path);
    }

    private static String enc(String s) {
        try {
            return URLEncoder.encode(s, "UTF-8");
        } catch (java.io.UnsupportedEncodingException e) {
            throw new IllegalStateException(e);
        }
    }

    private static byte[] readAll(InputStream in, int max) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) >= 0) {
            out.write(buf, 0, n);
            if (out.size() > max) throw new IOException("response too large");
        }
        return out.toByteArray();
    }

    private byte[] get(String path, int max) throws IOException {
        HttpURLConnection c = (HttpURLConnection) url(path).openConnection();
        try {
            c.setConnectTimeout(timeoutMs);
            c.setReadTimeout(timeoutMs);
            c.setUseCaches(false);
            c.setRequestProperty("Connection", "close");
            int code = c.getResponseCode();
            if (code != 200) {
                byte[] body = new byte[0];
                try {
                    InputStream err = c.getErrorStream();
                    if (err != null) body = readAll(err, 4096);
                } catch (IOException ignored) {
                    // no error body
                }
                String message = "HTTP " + code;
                long retry = 0;
                try {
                    JSONObject o = new JSONObject(new String(body, "UTF-8"));
                    message = o.optString("error", message);
                    retry = o.optLong("retryMs", 0);
                } catch (JSONException ignored) {
                    // not JSON
                }
                throw new ApiException(code, message, retry);
            }
            InputStream in = c.getInputStream();
            try {
                return readAll(in, max);
            } finally {
                in.close();
            }
        } finally {
            c.disconnect();
        }
    }

    private static JSONObject json(byte[] b) throws IOException {
        try {
            return new JSONObject(new String(b, "UTF-8"));
        } catch (JSONException e) {
            throw new IOException("The phone sent something unexpected");
        }
    }

    /** Checks that a Multiview phone is there. No PIN needed. */
    public Hello hello() throws IOException {
        JSONObject o = json(get("/hello", 4096));
        Hello h = new Hello();
        h.app = o.optString("app");
        h.name = o.optString("name");
        h.version = o.optInt("v");
        if (!"Multiview".equals(h.app)) throw new IOException("That isn't a Multiview phone");
        return h;
    }

    /** Trades the PIN shown on the phone for a token, and remembers it. */
    public String pair(String pin) throws IOException {
        JSONObject o = json(get("/pair?pin=" + enc(pin), 4096));
        token = o.optString("token");
        if (token.length() == 0) throw new IOException("The phone didn't give a token");
        return token;
    }

    public State state() throws IOException {
        return parseState(get("/t/" + token + "/state", 256 * 1024));
    }

    static State parseState(byte[] bytes) throws IOException {
        JSONObject o = json(bytes);
        State s = new State();
        s.rev = o.optLong("rev");
        s.name = o.optString("name");
        s.current = o.optString("current");
        JSONArray items = o.optJSONArray("items");
        for (int i = 0; items != null && i < items.length(); i++) {
            JSONObject j = items.optJSONObject(i);
            if (j == null) continue;
            Item it = new Item();
            it.id = j.optString("id");
            it.title = j.optString("title");
            it.mime = j.optString("mime", "video/mp4");
            it.durationMs = j.optLong("durationMs");
            it.size = j.optLong("size", -1);
            it.width = j.optInt("width");
            it.height = j.optInt("height");
            it.thumb = j.optBoolean("thumb");
            if (it.id.length() > 0) s.items.add(it);
        }
        JSONObject c = o.optJSONObject("cmd");
        if (c != null) {
            s.cmd.seq = c.optLong("seq");
            s.cmd.action = c.optString("action");
            s.cmd.arg = c.optLong("arg");
        }
        return s;
    }

    public String videoUrl(String id) throws IOException {
        return url("/t/" + token + "/video/" + enc(id)).toString();
    }

    public byte[] thumb(String id) throws IOException {
        return get("/t/" + token + "/thumb/" + enc(id), 1024 * 1024);
    }

    /** Tells the phone what the car is doing. [state] is loading, playing, paused, ended or error. */
    public void report(String id, long positionMs, long durationMs, String state, String message) throws IOException {
        get("/t/" + token + "/report?id=" + enc(id == null ? "" : id) + "&pos=" + positionMs + "&dur=" + durationMs +
                "&state=" + enc(state) + (message == null ? "" : "&msg=" + enc(message)), 4096);
    }

    public void bye() throws IOException {
        get("/t/" + token + "/bye", 4096);
    }
}
