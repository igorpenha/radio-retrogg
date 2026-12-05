function resolveEndpointUrl(value, fallback) {
  const url = value || fallback
  if (!import.meta.env.DEV) return url

  const parsedUrl = new URL(url, 'http://localhost')
  return `${parsedUrl.pathname}${parsedUrl.search}${parsedUrl.hash}`
}

export const radioConfig = {
  STREAM_URL: resolveEndpointUrl(
    import.meta.env.VITE_STREAM_URL,
    'https://sunset.igorfucknsystem.com.br/stream.mp3',
  ),
  STATUS_JSON_URL: resolveEndpointUrl(
    import.meta.env.VITE_STATUS_JSON_URL,
    'https://sunset.igorfucknsystem.com.br/status-json.xsl',
  ),
  POLLING_INTERVAL: 3000,
  DEFAULT_COVER: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?w=600&q=80',
}
