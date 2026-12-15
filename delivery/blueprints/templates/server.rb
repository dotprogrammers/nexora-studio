# frozen_string_literal: true
require 'webrick'
require 'json'

ITEMS = [{id: 1, title: 'Review brief', state: 'open'}, {id: 2, title: 'Plan work', state: 'done'}].freeze
def route(req)
  path = req.unparsed_uri.split('?').first
  if path == '/estimates'
    return [405, {error: 'method_not_allowed'}] unless req.request_method == 'POST'
    return [415, {error: 'unsupported_media_type'}] unless req['content-type'].to_s.split(';').first.to_s.strip.downcase == 'text/plain'
    return [400, {error: 'invalid_minutes'}] unless (1..4).cover?(req['content-length'].to_i)
    body = req.body.to_s
    return [400, {error: 'invalid_minutes'}] unless /\A[1-9][0-9]{0,3}\z/.match?(body) && body.to_i <= 1440
    return [200, {minutes: body.to_i, blocks: (body.to_i + 14) / 15}]
  end
  return [405, {error: 'method_not_allowed'}] unless req.request_method == 'GET'
  if %w[/health /ready].include?(path)
    return [200, {service: '@@ID@@', status: path == '/health' ? 'ok' : 'ready'}]
  end
  return [200, {items: ITEMS}] if path == '/work-items'
  if path.start_with?('/work-items/')
    key = path[12..-1]
    return [400, {error: 'invalid_id'}] unless /\A[1-9][0-9]{0,8}\z/.match?(key)
    item = ITEMS.find { |row| row[:id] == key.to_i }
    return [200, item] if item
  end
  [404, {error: 'not_found'}]
end

class WorkAPI < WEBrick::HTTPServlet::AbstractServlet
  def service(req, res)
    res.status, payload = route(req)
    res['Content-Type'] = 'application/json'
    res['Cache-Control'] = 'no-store'
    res.body = JSON.generate(payload)
  end
end

host = ENV['HOST'] == '0.0.0.0' ? '0.0.0.0' : '127.0.0.1'
server = WEBrick::HTTPServer.new(BindAddress: host, Port: Integer(ENV.fetch('PORT', '@@PORT@@')), AccessLog: [])
server.mount '/', WorkAPI
%w[INT TERM].each { |signal| trap(signal) { server.shutdown } }
server.start
