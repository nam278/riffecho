import { CapacitorHttp } from '@capacitor/core';
import { createNativeFetch, type NativeHttpClient } from './http';

const client: NativeHttpClient = {
  request: async ({ url, method, headers, data }) => {
    const response = await CapacitorHttp.request({
      url,
      method,
      headers,
      data,
      responseType: 'text',
    });

    return {
      status: response.status,
      headers: response.headers as Record<string, string>,
      data:
        typeof response.data === 'string'
          ? response.data
          : response.data == null
            ? ''
            : JSON.stringify(response.data),
    };
  },
};

export const nativeFetch = createNativeFetch(client);
