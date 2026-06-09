#!/usr/bin/env node

const os = require('os');
const express = require('express');
const { Bonjour } = require('bonjour-service');
const { createProxyMiddleware } = require('http-proxy-middleware');

const rawTarget = process.argv[2] || process.env.TARGET_URL;
const PORT = Number(process.env.LAN_PORT || process.argv[3] || 3030);
const HOST = '0.0.0.0';

function usage() {
  console.error('Usage: npm run forward -- http://localhost:3000/ [lan-port]');
  console.error('Example: npm run forward -- http://localhost:3000/ 3030');
}

function getLocalName() {
  const configured = process.env.LAN_HOSTNAME || os.hostname();
  return configured.replace(/\.local$/i, '') + '.local';
}

function normalizeTarget(value) {
  if (!value) return null;

  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin;
  } catch (error) {
    return null;
  }
}

const target = normalizeTarget(rawTarget);

if (!target || !Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  usage();
  process.exit(1);
}

const targetUrl = new URL(target);
const localName = getLocalName();
const lanUrl = `http://${localName}:${PORT}`;
const lanUrlWithSlash = `${lanUrl}/`;
const targetUrlWithSlash = `${target}/`;
const app = express();

function rewriteHeaderUrl(value, fromUrl, toUrl) {
  if (!value || typeof value !== 'string') return value;
  return value.replaceAll(fromUrl, toUrl).replaceAll(fromUrl.slice(0, -1), toUrl.slice(0, -1));
}

function rewriteRequestForTarget(proxyReq, req) {
  proxyReq.setHeader('host', targetUrl.host);
  proxyReq.setHeader('x-forwarded-host', targetUrl.host);
  proxyReq.setHeader('x-forwarded-port', targetUrl.port || (targetUrl.protocol === 'https:' ? '443' : '80'));
  proxyReq.setHeader('x-forwarded-proto', targetUrl.protocol.replace(':', ''));

  const origin = req.headers.origin;
  if (origin) {
    proxyReq.setHeader('origin', rewriteHeaderUrl(origin, lanUrlWithSlash, targetUrlWithSlash));
  }

  const referer = req.headers.referer;
  if (referer) {
    proxyReq.setHeader('referer', rewriteHeaderUrl(referer, lanUrlWithSlash, targetUrlWithSlash));
  }
}

function rewriteWebSocketRequestForTarget(proxyReq) {
  proxyReq.setHeader('host', targetUrl.host);
  proxyReq.setHeader('origin', target);
  proxyReq.setHeader('x-forwarded-host', targetUrl.host);
  proxyReq.setHeader('x-forwarded-port', targetUrl.port || (targetUrl.protocol === 'https:' ? '443' : '80'));
  proxyReq.setHeader('x-forwarded-proto', targetUrl.protocol.replace(':', ''));
}

function rewriteResponseForLan(proxyRes) {
  const location = proxyRes.headers.location;
  if (location) {
    proxyRes.headers.location = rewriteHeaderUrl(location, targetUrlWithSlash, lanUrlWithSlash);
  }
}

const proxyOptions = {
  target,
  changeOrigin: true,
  ws: true,
  xfwd: false,
  autoRewrite: true,
  protocolRewrite: 'http',
  cookieDomainRewrite: '',
  logLevel: 'warn',
  on: {
    proxyReq: rewriteRequestForTarget,
    proxyReqWs: rewriteWebSocketRequestForTarget,
    proxyRes: rewriteResponseForLan
  }
};

const proxy = createProxyMiddleware(proxyOptions);

app.get('/health', (req, res) => {
  res.json({ ok: true, target, url: lanUrl });
});

app.use(proxy);

const server = app.listen(PORT, HOST, () => {
  console.log(`Forwarding ${lanUrl} -> ${target}`);
  console.log('The LAN URL uses .local. If another device cannot resolve it, make sure mDNS/Avahi is running on this machine.');
});

server.on('upgrade', (req, socket, head) => {
  proxy.upgrade(req, socket, head);
});

const bonjour = new Bonjour();
const service = bonjour.publish({
  name: localName.replace(/\.local$/i, ''),
  type: 'http',
  port: PORT,
  host: localName
});

function shutdown() {
  service.stop(() => {
    bonjour.destroy();
    server.close(() => process.exit(0));
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);