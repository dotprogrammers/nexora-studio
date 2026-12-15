use std::env;
use std::io::{self, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::time::Duration;

const FIRST: &str = r#"{"id":1,"title":"Review brief","state":"open"}"#;
const SECOND: &str = r#"{"id":2,"title":"Plan work","state":"done"}"#;

fn fail(code: u16, reason: &str) -> (u16, String) {
    (code, format!(r#"{{"error":"{}"}}"#, reason))
}

fn number(text: &str, max: usize) -> Option<u32> {
    if text.len() > max || text.starts_with('0') || !text.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    text.parse().ok()
}

// Deliberately small HTTP/1.x demo. One bounded request per connection.
fn route(stream: &mut TcpStream) -> io::Result<(u16, String)> {
    let mut bytes = Vec::new();
    let mut byte = [0];
    while !bytes.ends_with(b"\r\n\r\n") {
        if bytes.len() >= 8192 { return Ok(fail(400, "bad_request")); }
        stream.read_exact(&mut byte)?;
        bytes.push(byte[0]);
    }
    let raw = String::from_utf8_lossy(&bytes);
    let mut lines = raw.lines();
    let mut parts = lines.next().unwrap_or("").split_whitespace();
    let method = parts.next().unwrap_or("");
    let path = parts.next().unwrap_or("").split('?').next().unwrap_or("");
    if path == "/estimates" {
        if method != "POST" { return Ok(fail(405, "method_not_allowed")); }
        let mut length = None;
        let mut plain = false;
        for line in lines {
            if let Some((key, value)) = line.split_once(':') {
                if key.eq_ignore_ascii_case("content-length") { length = value.trim().parse::<usize>().ok(); }
                if key.eq_ignore_ascii_case("content-type") {
                    plain = value.split(';').next().unwrap_or("").trim().eq_ignore_ascii_case("text/plain");
                }
            }
        }
        if !plain { return Ok(fail(415, "unsupported_media_type")); }
        let n = length.unwrap_or(0);
        if !(1..=4).contains(&n) { return Ok(fail(400, "invalid_minutes")); }
        let mut body = [0; 4];
        stream.read_exact(&mut body[..n])?;
        if let Some(minutes) = number(std::str::from_utf8(&body[..n]).unwrap_or(""), 4) {
            if minutes <= 1440 {
                return Ok((200, format!(r#"{{"minutes":{},"blocks":{}}}"#, minutes, (minutes + 14) / 15)));
            }
        }
        return Ok(fail(400, "invalid_minutes"));
    }
    if method != "GET" { return Ok(fail(405, "method_not_allowed")); }
    Ok(match path {
        "/health" => (200, r#"{"service":"@@ID@@","status":"ok"}"#.into()),
        "/ready" => (200, r#"{"service":"@@ID@@","status":"ready"}"#.into()),
        "/work-items" => (200, format!(r#"{{"items":[{},{}]}}"#, FIRST, SECOND)),
        _ => match path.strip_prefix("/work-items/") {
            Some(key) => match number(key, 9) {
                Some(1) => (200, FIRST.into()),
                Some(2) => (200, SECOND.into()),
                Some(_) => fail(404, "not_found"),
                None => fail(400, "invalid_id"),
            },
            None => fail(404, "not_found"),
        },
    })
}

fn main() -> io::Result<()> {
    let host = if env::var("HOST").as_deref() == Ok("0.0.0.0") { "0.0.0.0" } else { "127.0.0.1" };
    let port: u16 = env::var("PORT").unwrap_or_else(|_| "@@PORT@@".into()).parse().expect("invalid port");
    let listener = TcpListener::bind((host, port))?;
    for socket in listener.incoming() {
        let mut stream = match socket { Ok(s) => s, Err(_) => continue };
        let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
        let _ = stream.set_write_timeout(Some(Duration::from_secs(5)));
        let (code, body) = route(&mut stream).unwrap_or_else(|_| fail(400, "bad_request"));
        let message = match code { 200 => "OK", 400 => "Bad Request", 405 => "Method Not Allowed",
                                   415 => "Unsupported Media Type", _ => "Not Found" };
        let _ = write!(stream, "HTTP/1.1 {} {}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n{}", code, message, body.len(), body);
    }
    Ok(())
}
