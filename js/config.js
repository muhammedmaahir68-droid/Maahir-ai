/**
 * Environment & Backend Configuration Manager
 */

export const config = {
  // Resolves backend API URL (Local vs Render Production)
  getBackendUrl() {
    const savedUrl = localStorage.getItem('maahir_backend_url');
    if (savedUrl) return savedUrl.replace(/\/$/, '');

    // Default to current host if served by server.js, else default Render target
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      return window.location.origin;
    }

    return 'https://maahir-ai-backend.onrender.com';
  },

  setBackendUrl(url) {
    if (!url) {
      localStorage.removeItem('maahir_backend_url');
    } else {
      localStorage.setItem('maahir_backend_url', url.trim());
    }
  }
};
