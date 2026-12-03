import crypto from 'node:crypto';
import { ProxyAgent, fetch as undiciFetch, type RequestInit as UndiciRequestInit } from 'undici';
import type { EvidenceRecord, EvidenceSource } from './types';

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
  sha256: string;
  status: number;
}

const cache = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<FetchMetaResult<unknown>>>();

let cachedProxyDispatcher: ProxyAgent | undefined | null = null;

function getProxyDispatcher(): ProxyAgent | undefined {
  if (cachedProxyDispatcher !== null) {
    return cachedProxyDispatcher;
  }
  const proxyUrl = process.env.HTTPS_PROXY || process.env.HTTP_PROXY || '';
  if (proxyUrl.trim().length > 0) {
    cachedProxyDispatcher = new ProxyAgent(proxyUrl.trim());
  } else {
    cachedProxyDispatcher = undefined;
  }
  return cachedProxyDispatcher;
}

/**
 * Strips any CoinGecko API key or sensitive credential pattern from strings.
 */
export function sanitizeSecrets(input: string): string {
  const configuredKey = process.env.COINGECKO_API_KEY?.trim();
  let output = input.replace(/CG-[A-Za-z0-9_-]{8,}/g, '[REDACTED_KEY]');
  if (configuredKey && configuredKey.length >= 8) {
    output = output.split(configuredKey).join('[REDACTED_KEY]');
  }
  return output.replace(/(x-cg-(?:pro|demo)-api-key\s*[:=]\s*)([^\s,;]+)/gi, '$1[REDACTED_KEY]');
}

/**
 * Recursively sanitizes JSON-like structures so no secret ever appears in evidence drawers or API responses.
 */
export function sanitizeUnknown(value: unknown): unknown {
  if (typeof value === 'string') {
    return sanitizeSecrets(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeUnknown(item));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (/api[_-]?key|authorization|token|secret/i.test(k) && typeof v === 'string' && v.startsWith('CG-')) {
        out[k] = '[REDACTED_KEY]';
      } else {
        out[k] = sanitizeUnknown(v);
      }
    }
    return out;
  }
  return value;
}

export class HttpError extends Error {
  status: number;
  url: string;
  bodySnippet: string;

  constructor(status: number, url: string, bodySnippet: string) {
    const safeUrl = sanitizeSecrets(url);
    const safeSnippet = sanitizeSecrets(bodySnippet);
    super(`HTTP ${status} from ${safeUrl}: ${safeSnippet}`);
    this.status = status;
    this.url = safeUrl;
    this.bodySnippet = safeSnippet;
  }
}

export interface FetchMetaResult<T> {
  data: T;
  status: number;
  latencyMs: number;
  fetchedAt: string;
  sha256: string;
  sanitizedUrl: string;
  cached: boolean;
}

export async function fetchJsonWithMeta<T>(
  url: string,
  options?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    ttlMs?: number;
    timeoutMs?: number;
    cacheKey?: string;
  }
): Promise<FetchMetaResult<T>> {
  const method = options?.method ?? 'GET';
  const ttlMs = options?.ttlMs ?? 0;
  const timeoutMs = options?.timeoutMs ?? 12000;
  const cacheKey = options?.cacheKey ?? `${method}:${url}:${options?.body ?? ''}`;
  const sanitizedUrl = sanitizeSecrets(url);

  if (ttlMs > 0) {
    const existing = cache.get(cacheKey);
    if (existing && existing.expiresAt > Date.now()) {
      return {
        data: existing.data as T,
        status: existing.status,
        latencyMs: 0,
        fetchedAt: new Date().toISOString(),
        sha256: existing.sha256,
        sanitizedUrl,
        cached: true,
      };
    }
  }

  const pending = inFlight.get(cacheKey);
  if (pending) {
    return (await pending) as FetchMetaResult<T>;
  }

  const runner = (async (): Promise<FetchMetaResult<unknown>> => {
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const dispatcher = getProxyDispatcher();
      const init: UndiciRequestInit = {
        method,
        headers: {
          accept: 'application/json',
          ...(options?.headers ?? {}),
        },
        body: options?.body,
        signal: controller.signal,
        ...(dispatcher ? { dispatcher } : {}),
      };

      const res = await undiciFetch(url, init);
      const text = await res.text();
      const latencyMs = Date.now() - started;
      const fetchedAt = new Date().toISOString();
      const sha256 = crypto.createHash('sha256').update(text).digest('hex');

      if (!res.ok) {
        throw new HttpError(res.status, sanitizedUrl, text.slice(0, 260));
      }

      const parsed = JSON.parse(text) as unknown;
      if (ttlMs > 0) {
        cache.set(cacheKey, {
          expiresAt: Date.now() + ttlMs,
          data: parsed,
          sha256,
          status: res.status,
        });
      }

      return {
        data: parsed,
        status: res.status,
        latencyMs,
        fetchedAt,
        sha256,
        sanitizedUrl,
        cached: false,
      };
    } finally {
      clearTimeout(timer);
      inFlight.delete(cacheKey);
    }
  })();

  inFlight.set(cacheKey, runner);
  return (await runner) as FetchMetaResult<T>;
}

export interface EvidenceCollector {
  add: (entry: {
    tool: string;
    source: EvidenceSource;
    endpoint: string;
    httpStatus: number;
    fetchedAt: string;
    latencyMs: number;
    sha256: string;
    cached?: boolean;
    summary: string;
    rawSnippet: unknown;
  }) => string;
  list: () => EvidenceRecord[];
}

export function createEvidenceCollector(): EvidenceCollector {
  const items: EvidenceRecord[] = [];
  return {
    add(entry) {
      const id = `E${items.length + 1}`;
      items.push({
        id,
        tool: entry.tool,
        source: entry.source,
        endpoint: sanitizeSecrets(entry.endpoint),
        httpStatus: entry.httpStatus,
        fetchedAt: entry.fetchedAt,
        latencyMs: entry.latencyMs,
        sha256: entry.sha256,
        cached: entry.cached,
        summary: sanitizeSecrets(entry.summary),
        rawSnippet: sanitizeUnknown(entry.rawSnippet),
      });
      return id;
    },
    list() {
      return [...items];
    },
  };
}
