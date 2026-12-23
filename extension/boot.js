(() => {
  const status = document.querySelector('#status');
  if (!status) return;
  window.addEventListener('error',event=>{
    if (event.target instanceof HTMLScriptElement && event.target.src.endsWith('/workspace.js')) {
      status.textContent='SNAPIK could not start. In Chrome Developer Mode, load dist/unpacked or dist/unpacked-dev and select Reload.';
    }
  },true);
})();
