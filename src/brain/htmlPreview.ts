export type PreviewFile = { path: string; language: string; content: string; purpose: string };

export function buildHtmlPreview(files: PreviewFile[], entryPath: string): string {
  const byPath = new Map(files.map((file) => [file.path.replace(/\\/g, '/'), file]));
  const resolveLocal = (reference: string, from: string) => {
    if (!reference || /^(?:[a-z]+:|\/\/|#|data:)/i.test(reference)) return null;
    const clean = reference.split(/[?#]/, 1)[0];
    const parts = from.split('/').slice(0, -1).concat(clean.split('/')).filter((part) => part && part !== '.');
    const stack: string[] = [];
    for (const part of parts) {
      if (part === '..') stack.pop();
      else stack.push(part);
    }
    return stack.join('/');
  };
  const htmlFile = byPath.get(entryPath.replace(/\\/g, '/'));
  if (!htmlFile) return '<!doctype html><p>HTML entry file not found.</p>';
  let html = htmlFile.content.replace(/<!--[\s\S]*?-->/g, '');
  html = html.replace(/<link\b([^>]*?)href\s*=\s*(['"])([^'"]+)\2([^>]*)>/gi, (_tag, before, _quote, href, after) => {
    if (!/\bstylesheet\b/i.test(before + after)) return '';
    const localPath = resolveLocal(href, htmlFile.path);
    const asset = localPath ? byPath.get(localPath) : undefined;
    return asset ? '<style>\n' + asset.content.replace(/<\/style/gi, '<\\/style') + '\n</style>' : '';
  });
  html = html.replace(/<script\b([^>]*?)src\s*=\s*(['"])([^'"]+)\2([^>]*)>\s*<\/script>/gi, (_tag, before, _quote, src, after) => {
    const localPath = resolveLocal(src, htmlFile.path);
    const asset = localPath ? byPath.get(localPath) : undefined;
    if (!asset || /\btype\s*=\s*(['"])module\1/i.test(before + after)) return '';
    return '<script>\n' + asset.content.replace(/<\/script/gi, '<\\/script') + '\n</script>';
  });
  const policy = "default-src 'none'; img-src data: blob:; style-src 'unsafe-inline' data:; font-src data:; script-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-src 'none'";
  const policyTag = '<meta http-equiv="Content-Security-Policy" content="' + policy + '">';
  const previewDiagnostics = '<script>(() => { const report = (message) => { try { parent.postMessage({ type: "omini-preview-diagnostic", message: String(message).slice(0, 500) }, "*"); } catch {} }; addEventListener("error", (event) => report(event.message || "Preview script error")); addEventListener("unhandledrejection", (event) => report(event.reason?.message || event.reason || "Unhandled promise rejection")); const originalError = console.error.bind(console); console.error = (...args) => { report("Console error: " + args.map((value) => value?.message || value).join(" ")); originalError(...args); }; const originalWarn = console.warn.bind(console); console.warn = (...args) => { report("Console warning: " + args.map((value) => value?.message || value).join(" ")); originalWarn(...args); }; })();<\\/script>';
  return /<head\b[^>]*>/i.test(html)
    ? html.replace(/<head\b[^>]*>/i, (head) => head + policyTag + previewDiagnostics)
    : '<!doctype html><html><head>' + policyTag + previewDiagnostics + '</head><body>' + html + '</body></html>';
}
