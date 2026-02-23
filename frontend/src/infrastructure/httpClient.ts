export interface HttpResponse {
    ok: boolean;
    status: number;
    json(): Promise<any>;
    blob(): Promise<Blob>;
    headers: { get(name: string): string | null };
}

export interface HttpClient {
    get(url: string): Promise<HttpResponse>;
    post(url: string, body: unknown, options?: { signal?: import("node:url").URL | AbortSignal }): Promise<HttpResponse>;
}

export class FetchHttpClient implements HttpClient {
    async get(url: string): Promise<HttpResponse> {
        return fetch(url);
    }

    async post(url: string, body: unknown, options?: { signal?: AbortSignal }): Promise<HttpResponse> {
        return fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
            signal: options?.signal,
        });
    }
}

export const httpClient = new FetchHttpClient();
