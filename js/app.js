import { initUI, clearChat, copyLast, sendMessage } from './ui.js';

// Initialize the application when the DOM is fully loaded
document.addEventListener('DOMContentLoaded', () => {
  initUI();

  // Bind key functions to the window object to support inline HTML event handlers (e.g., onclick)
  // while keeping code modularized and tidy.
  window.clearChat = clearChat;
  window.copyLast = copyLast;
  window.sendMessage = sendMessage;
});
