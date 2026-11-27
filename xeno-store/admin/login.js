const f = document.getElementById('f'), err = document.getElementById('err'), b = document.getElementById('b');
f.addEventListener('submit', async (ev) => {
  ev.preventDefault(); err.hidden = true; b.disabled = true;
  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'xeno' },
      body: JSON.stringify({ email: document.getElementById('e').value, password: document.getElementById('p').value, code: document.getElementById('c').value }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok && d.need_code) { document.getElementById('codeRow').hidden = false; document.getElementById('c').focus(); }
    else if (res.ok) location.reload();
    else { err.textContent = d.error || 'حصل خطأ'; err.hidden = false; }
  } catch { err.textContent = 'مشكلة في الاتصال'; err.hidden = false; }
  b.disabled = false;
});
