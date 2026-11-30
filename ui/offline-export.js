(() => {
  const frame = document.getElementById('codex-visualization');
  frame.addEventListener('load', () => frame.contentWindow.postMessage({type:'ufh-offline-export-ready'}, '*'));
  window.addEventListener('message', event => {
    if (event.source !== frame.contentWindow || event.data?.type !== 'ufh-download-json') return;
    const text = event.data.text;
    if (typeof text !== 'string' || text.length > 3000000) return;
    try { JSON.parse(text); } catch { return; }
    const url = URL.createObjectURL(new Blob([text], {type:'application/json;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'water-floor-project.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  });
})();
