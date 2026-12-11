(async () => {
  const status = document.querySelector('[role="status"]');
  const encoded = new URLSearchParams(location.hash.slice(1)).get('k');
  if (!encoded) return;
  const bytes = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
  try {
    if (!/^[A-Za-z0-9_-]{43}$/.test(encoded)) throw Error('Invalid key');
    status.textContent = 'プレビューを開いています…';
    const raw = bytes(encoded.replace(/-/g, '+').replace(/_/g, '/'));
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    const response = await fetch('preview.bin', {cache: 'no-cache'});
    if (!response.ok) throw Error('Preview unavailable');
    const packet = new Uint8Array(await response.arrayBuffer());
    const decrypted = await crypto.subtle.decrypt({name: 'AES-GCM', iv: packet.subarray(0, 12)}, key, packet.subarray(12));
    const stream = new Blob([decrypted]).stream().pipeThrough(new DecompressionStream('gzip'));
    const {html, css, js, assets} = await new Response(stream).json();
    const types = {jpg:'image/jpeg',png:'image/png',woff2:'font/woff2',txt:'text/plain'};
    let markup = html.replace('<link rel="stylesheet" href="site.css">', () => '<style>' + css + '</style>')
      .replace('<script src="site.js" defer></script>', '')
      .replace('</body>', () => '<script>' + js + '</script></body>');
    for (const [path, data] of Object.entries(assets)) {
      if (!markup.includes(path)) continue;
      const blob = new Blob([bytes(data)], { type: types[path.split('.').pop()] });
      markup = markup.replaceAll(path, URL.createObjectURL(blob));
    }
    const frame = document.createElement('iframe');
    frame.title = 'デザインプレビュー';
    frame.addEventListener('load', () => frame.focus(), {once:true});
    frame.srcdoc = markup;
    document.body.replaceChildren(frame);
  } catch {
    status.textContent = 'プレビューを開けませんでした。閲覧用リンクを確認して、もう一度開いてください。';
  }
})();

