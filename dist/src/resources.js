// Bundled files can be opened from disk in browsers that disallow fetch
// for local data. The hosted edition keeps using same-origin binary files.
export async function readBytes(url) {
  if (typeof url === 'string' && url.startsWith('data:')) {
    const payload = url.slice(url.indexOf(',') + 1)
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(payload).buffer
    const bytes = atob(payload)
    const buffer = new Uint8Array(bytes.length)
    for (let i = 0; i < bytes.length; i++) buffer[i] = bytes.charCodeAt(i)
    return buffer.buffer
  }
  const response = await fetch(url)
  if (!response.ok) throw new Error('Local file missing')
  return response.arrayBuffer()
}
