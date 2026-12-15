import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Executors;

public class Main {
    static final String[] ITEMS = {
        "{\"id\":1,\"title\":\"Review brief\",\"state\":\"open\"}",
        "{\"id\":2,\"title\":\"Plan work\",\"state\":\"done\"}"
    };

    static void reply(HttpExchange x, int code, String json) throws IOException {
        byte[] data = json.getBytes(StandardCharsets.UTF_8);
        x.getResponseHeaders().set("Content-Type", "application/json");
        x.getResponseHeaders().set("Cache-Control", "no-store");
        x.sendResponseHeaders(code, data.length);
        try (var out = x.getResponseBody()) { out.write(data); }
    }

    static void error(HttpExchange x, int code, String reason) throws IOException {
        reply(x, code, "{\"error\":\"" + reason + "\"}");
    }

    static void handle(HttpExchange x) throws IOException {
        try {
            String path = x.getRequestURI().getRawPath();
            String method = x.getRequestMethod();
            if ("/estimates".equals(path)) {
                if (!method.equals("POST")) { error(x, 405, "method_not_allowed"); return; }
                String type = x.getRequestHeaders().getFirst("Content-Type");
                if (type == null || !type.split(";", 2)[0].trim().equalsIgnoreCase("text/plain")) {
                    error(x, 415, "unsupported_media_type"); return;
                }
                String body = new String(x.getRequestBody().readNBytes(5), StandardCharsets.US_ASCII);
                if (!body.matches("[1-9][0-9]{0,3}") || Integer.parseInt(body) > 1440) {
                    error(x, 400, "invalid_minutes"); return;
                }
                int minutes = Integer.parseInt(body);
                reply(x, 200, "{\"minutes\":" + minutes + ",\"blocks\":" + ((minutes + 14) / 15) + "}");
                return;
            }
            if (!method.equals("GET")) { error(x, 405, "method_not_allowed"); return; }
            if ("/health".equals(path) || "/ready".equals(path)) {
                String status = path.equals("/health") ? "ok" : "ready";
                reply(x, 200, "{\"service\":\"@@ID@@\",\"status\":\"" + status + "\"}");
                return;
            }
            if ("/work-items".equals(path)) {
                reply(x, 200, "{\"items\":[" + String.join(",", ITEMS) + "]}"); return;
            }
            if (path != null && path.startsWith("/work-items/")) {
                String key = path.substring(12);
                if (!key.matches("[1-9][0-9]{0,8}")) { error(x, 400, "invalid_id"); return; }
                int id = Integer.parseInt(key);
                if (id <= ITEMS.length) { reply(x, 200, ITEMS[id - 1]); return; }
            }
            error(x, 404, "not_found");
        } finally {
            x.close();
        }
    }

    public static void main(String[] args) throws IOException {
        String host = "0.0.0.0".equals(System.getenv("HOST")) ? "0.0.0.0" : "127.0.0.1";
        int port = Integer.parseInt(System.getenv().getOrDefault("PORT", "@@PORT@@"));
        var server = HttpServer.create(new InetSocketAddress(host, port), 64);
        server.createContext("/", Main::handle);
        server.setExecutor(Executors.newFixedThreadPool(4));
        server.start();
    }
}
