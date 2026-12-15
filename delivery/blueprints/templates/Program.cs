using System.Text;
using System.Text.RegularExpressions;

var host = Environment.GetEnvironmentVariable("HOST") == "0.0.0.0" ? "0.0.0.0" : "127.0.0.1";
var port = int.Parse(Environment.GetEnvironmentVariable("PORT") ?? "@@PORT@@");
var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();
var items = new[] {
    new { id = 1, title = "Review brief", state = "open" },
    new { id = 2, title = "Plan work", state = "done" }
};

app.Run(async context => {
    var request = context.Request;
    var path = request.Path.Value ?? "";
    context.Response.Headers.CacheControl = "no-store";
    async Task Fail(int code, string error) {
        context.Response.StatusCode = code;
        await context.Response.WriteAsJsonAsync(new { error });
    }
    if (path == "/estimates") {
        if (request.Method != "POST") { await Fail(405, "method_not_allowed"); return; }
        if (!string.Equals(request.ContentType?.Split(';')[0].Trim(), "text/plain", StringComparison.OrdinalIgnoreCase)) {
            await Fail(415, "unsupported_media_type"); return;
        }
        if (request.ContentLength is null or < 1 or > 4) { await Fail(400, "invalid_minutes"); return; }
        var buffer = new byte[(int)request.ContentLength.Value];
        await request.Body.ReadExactlyAsync(buffer);
        var body = Encoding.ASCII.GetString(buffer);
        if (!Regex.IsMatch(body, @"\A[1-9][0-9]{0,3}\z") || !int.TryParse(body, out var minutes) || minutes > 1440) {
            await Fail(400, "invalid_minutes"); return;
        }
        await context.Response.WriteAsJsonAsync(new { minutes, blocks = (minutes + 14) / 15 }); return;
    }
    if (request.Method != "GET") { await Fail(405, "method_not_allowed"); return; }
    if (path == "/health" || path == "/ready") {
        await context.Response.WriteAsJsonAsync(new { service = "@@ID@@", status = path == "/health" ? "ok" : "ready" });
        return;
    }
    if (path == "/work-items") { await context.Response.WriteAsJsonAsync(new { items }); return; }
    if (path.StartsWith("/work-items/", StringComparison.Ordinal)) {
        var key = path[12..];
        if (!Regex.IsMatch(key, @"\A[1-9][0-9]{0,8}\z")) { await Fail(400, "invalid_id"); return; }
        var id = int.Parse(key);
        if (id <= items.Length) { await context.Response.WriteAsJsonAsync(items[id - 1]); return; }
    }
    await Fail(404, "not_found");
});
app.Run($"http://{host}:{port}");
