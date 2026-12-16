'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isStudioURL, isRequestAllowed, isDocumentAllowed } = require('../desktop/policy.cjs');
const offline = 'file:///app/www/offline.html';

test('exact HTTPS origin accepts app paths, query strings and hash navigation', () => {
  for (const url of ['https://studio.cuteadmoa.site', 'https://studio.cuteadmoa.site:443/work?tab=1#task']) assert.equal(isStudioURL(url), true);
});
test('lookalike origins, insecure URLs, credentials and native protocols fail closed', () => {
  for (const url of ['https://studio.cuteadmoa.site.evil.test', 'https://evil.test/?studio.cuteadmoa.site', 'http://studio.cuteadmoa.site', 'https://studio.cuteadmoa.site:444', 'https://user:pass@studio.cuteadmoa.site', 'file:///etc/passwd', 'javascript:alert(1)', 'data:text/html,test', 'mailto:person@example.com', '//studio.cuteadmoa.site', 'not a URL', null]) assert.equal(isStudioURL(url), false, String(url));
});
test('only the bundled offline document can load as a file', () => {
  assert.equal(isDocumentAllowed(offline, offline), true);
  assert.equal(isDocumentAllowed(offline + '?spoof', offline), false);
  assert.equal(isDocumentAllowed('file:///etc/passwd', offline), false);
});
test('a blob URL with a Studio origin is not an approved document', () => {
  assert.equal(isStudioURL('blob:https://studio.cuteadmoa.site/attacker-generated-id'), false);
});
test('foreign frames and redirects cannot become embedded pages', () => {
  for (const resourceType of ['mainFrame', 'subFrame']) {
    assert.equal(isRequestAllowed({url:'https://attacker.test',resourceType}, offline), false);
    assert.equal(isRequestAllowed({url:'https://studio.cuteadmoa.site/projects',resourceType}, offline), true);
  }
});
test('secure CDN resources work but insecure resource loads are blocked', () => {
  assert.equal(isRequestAllowed({url:'https://cdn.example.com/style.css',resourceType:'stylesheet'}, offline), true);
  assert.equal(isRequestAllowed({url:'wss://studio.cuteadmoa.site/ws',resourceType:'webSocket'}, offline), true);
  for (const url of ['http://studio.cuteadmoa.site/api','ws://studio.cuteadmoa.site/ws','file:///private/key']) assert.equal(isRequestAllowed({url,resourceType:'xhr'}, offline), false);
});
