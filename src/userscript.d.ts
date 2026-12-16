interface GMResponse {
  status: number;
  responseText: string;
}

declare const GM: {
  getValue(key: string, fallback: null): Promise<unknown>;
  setValue(key: string, value: string): Promise<void>;
  xmlHttpRequest(options: {
    method: 'GET' | 'POST';
    url: string;
    headers: Record<string, string>;
    data?: string;
    responseType: 'text';
    timeout: number;
    onerror(): void;
    ontimeout(): void;
    onabort(): void;
  }): Promise<GMResponse>;
};
