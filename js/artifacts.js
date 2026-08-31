/**
 * MaahirAI 4.0 Artifact Generator
 */

export function renderArtifactCard({ id, title, type, content, language = 'markdown' }) {
  const artifactId = id || `artifact-${Date.now()}`;
  
  return `
    <div class="artifact-card" id="${artifactId}" style="background: var(--surface2); border: 1px solid var(--accent); border-radius: 12px; margin: 12px 0; padding: 14px; box-shadow: 0 4px 16px rgba(0,0,0,0.3);">
      <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--border); padding-bottom: 8px; margin-bottom: 10px;">
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="font-size: 16px;">📦</span>
          <strong style="font-size: 13px; color: var(--accent2);">${escapeHtml(title)}</strong>
          <span style="font-size: 10px; background: rgba(124,109,248,0.2); color: var(--accent2); padding: 2px 6px; border-radius: 4px;">${type.toUpperCase()}</span>
        </div>
        <button class="msg-action-btn" onclick="copyArtifact('${artifactId}')" style="font-size: 11px;">Copy Artifact</button>
      </div>

      <div class="artifact-content" style="max-height: 400px; overflow-y: auto; font-size: 13px;">
        ${type === 'code' ? `<pre style="background: var(--surface3); padding: 10px; border-radius: 6px; overflow-x: auto;"><code id="${artifactId}-code">${escapeHtml(content)}</code></pre>` : `<div id="${artifactId}-text">${content}</div>`}
      </div>
    </div>
  `;
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

if (typeof window !== 'undefined') {
  window.copyArtifact = function(artifactId) {
    const el = document.getElementById(`${artifactId}-code`) || document.getElementById(`${artifactId}-text`);
    if (el) {
      navigator.clipboard.writeText(el.innerText)
        .then(() => alert('Artifact copied to clipboard!'))
        .catch(() => {});
    }
  };
}
