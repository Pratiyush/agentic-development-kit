import { Client } from '@elastic/elasticsearch';
import type { QueryDslQueryContainer } from '@elastic/elasticsearch/lib/api/types';
import { config } from '../config';

let client: Client | null = null;

export function getESClient(): Client {
  if (!client) {
    client = new Client({
      node: config.elasticsearch.url,
      auth: {
        username: config.elasticsearch.username,
        password: config.elasticsearch.password,
      },
      tls: {
        rejectUnauthorized: false,
      },
    });
  }
  return client;
}

export interface CodeSearchHit {
  _id: string;
  _score: number;
  _source: {
    filePath: string;
    content: string;
    language: string;
    repository: string;
    lastModified: string;
  };
}

export interface LogHit {
  _id: string;
  _score: number;
  _source: {
    '@timestamp': string;
    level: string;
    message: string;
    service: string;
    traceId?: string;
    error?: {
      type: string;
      message: string;
      stackTrace?: string;
    };
  };
}

export async function searchCode(
  query: string,
  maxResults = 5
): Promise<CodeSearchHit[]> {
  const es = getESClient();
  try {
    const response = await es.search({
      index: config.elasticsearch.codeIndex,
      body: {
        query: {
          multi_match: {
            query,
            fields: ['content^2', 'filePath', 'language'],
            type: 'best_fields',
            fuzziness: 'AUTO',
          },
        },
        size: maxResults,
        _source: true,
      },
    });

    return (response.hits.hits as CodeSearchHit[]).filter((hit) => hit._source);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[ES] Code search error:', message);
    return [];
  }
}

export async function searchRecentErrors(
  service?: string,
  hoursBack = 24,
  maxResults = 10
): Promise<LogHit[]> {
  const es = getESClient();
  try {
    const must: QueryDslQueryContainer[] = [
      { match: { level: 'error' } },
      {
        range: {
          '@timestamp': {
            gte: `now-${hoursBack}h`,
            lte: 'now',
          },
        },
      },
    ];

    if (service) {
      must.push({ match: { service } });
    }

    const response = await es.search({
      index: config.elasticsearch.logsIndex,
      body: {
        query: {
          bool: { must },
        },
        sort: [{ '@timestamp': { order: 'desc' } }],
        size: maxResults,
        _source: true,
      },
    });

    return (response.hits.hits as LogHit[]).filter((hit) => hit._source);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[ES] Log search error:', message);
    return [];
  }
}

export async function indexCodeFile(
  filePath: string,
  content: string,
  language: string,
  repository: string
): Promise<void> {
  const es = getESClient();
  try {
    await es.index({
      index: config.elasticsearch.codeIndex,
      id: `${repository}:${filePath}`,
      document: {
        filePath,
        content,
        language,
        repository,
        lastModified: new Date().toISOString(),
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[ES] Index error:', message);
    throw err;
  }
}

export async function testConnection(): Promise<boolean> {
  try {
    const es = getESClient();
    await es.ping();
    return true;
  } catch {
    return false;
  }
}
