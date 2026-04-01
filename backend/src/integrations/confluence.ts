import axios, { AxiosInstance } from 'axios';
import { config } from '../config';

export interface ConfluencePage {
  id: string;
  title: string;
  space: string;
  body: string;
  url: string;
  lastModified: string;
  author: string;
}

let confluenceClient: AxiosInstance | null = null;

function getConfluenceClient(): AxiosInstance | null {
  if (!config.confluence.baseUrl || !config.confluence.apiToken) {
    return null;
  }

  if (!confluenceClient) {
    const token = Buffer.from(
      `${config.confluence.userEmail}:${config.confluence.apiToken}`
    ).toString('base64');

    confluenceClient = axios.create({
      baseURL: `${config.confluence.baseUrl}/rest/api`,
      headers: {
        Authorization: `Basic ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      timeout: 15000,
    });

    confluenceClient.interceptors.response.use(
      (res) => res,
      (err) => {
        const msg = err.response?.data?.message || err.message;
        console.error('[Confluence] API error:', msg);
        return Promise.reject(new Error(`Confluence API error: ${msg}`));
      }
    );
  }
  return confluenceClient;
}

export async function searchPages(query: string, maxResults = 5): Promise<ConfluencePage[]> {
  const client = getConfluenceClient();
  if (!client) {
    console.warn('[Confluence] Client not configured, skipping search');
    return [];
  }

  try {
    const response = await client.get('/content/search', {
      params: {
        cql: `text ~ "${query}" AND space.key = "${config.confluence.spaceKey}" AND type = page ORDER BY lastModified DESC`,
        limit: maxResults,
        expand: 'body.storage,version,space',
      },
    });

    return response.data.results.map((page: unknown) => {
      const p = page as Record<string, unknown>;
      const space = p.space as Record<string, unknown>;
      const body = p.body as Record<string, unknown>;
      const storage = body?.storage as Record<string, unknown>;
      const version = p.version as Record<string, unknown>;
      const by = version?.by as Record<string, unknown>;
      const links = p._links as Record<string, unknown>;
      return {
        id: p.id as string,
        title: p.title as string,
        space: (space?.key as string) || '',
        body: stripHtml((storage?.value as string) || ''),
        url: `${config.confluence.baseUrl}${links?.webui || ''}`,
        lastModified: (version?.when as string) || '',
        author: (by?.displayName as string) || 'Unknown',
      };
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[Confluence] Search error:', message);
    return [];
  }
}

export async function getPage(pageId: string): Promise<ConfluencePage | null> {
  const client = getConfluenceClient();
  if (!client) return null;

  try {
    const response = await client.get(`/content/${pageId}`, {
      params: { expand: 'body.storage,version,space' },
    });

    const p = response.data;
    const space = p.space as Record<string, unknown>;
    const body = p.body as Record<string, unknown>;
    const storage = body?.storage as Record<string, unknown>;
    const version = p.version as Record<string, unknown>;
    const by = version?.by as Record<string, unknown>;
    const links = p._links as Record<string, unknown>;

    return {
      id: p.id,
      title: p.title,
      space: (space?.key as string) || '',
      body: stripHtml((storage?.value as string) || ''),
      url: `${config.confluence.baseUrl}${links?.webui || ''}`,
      lastModified: (version?.when as string) || '',
      author: (by?.displayName as string) || 'Unknown',
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[Confluence] Get page error:', message);
    return null;
  }
}

export async function searchByTicketKey(ticketKey: string): Promise<ConfluencePage[]> {
  return searchPages(ticketKey);
}

function stripHtml(html: string): string {
  // Remove HTML tags and decode common entities
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .substring(0, 2000); // Limit length for LLM context
}

export function isConfigured(): boolean {
  return !!(config.confluence.baseUrl && config.confluence.apiToken);
}
