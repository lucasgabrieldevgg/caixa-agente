// Pure expiry selection for the daily cleanup — no Firebase, no secrets,
// injectable clock, so tests can prove TTL/permanent behaviour on a
// disposable in-memory box set without touching real boxes.
//
// A box is expired when its last-activity stamp (`criado`) is older than
// its own window (`ttlHoras`, 1–168h chosen at creation; default
// `ttlDias` days). The permanent box is NEVER selected: neither by its
// code (the CAIXA_CODIGO secret, passed in by the caller) nor by the
// `permanente: true` flag stored on its node.
export function selecionarVencidas(boxes, { agora, ttlDias = 7, codigoPermanente = '' } = {}) {
  const now = typeof agora === 'number' ? agora : Date.now();
  const vencidas = [];
  for (const [code, v] of Object.entries(boxes || {})) {
    const box = v || {};
    if (code === codigoPermanente || box.permanente === true) continue;
    const t = typeof box.criado === 'number' ? box.criado : 0;
    const ttlH = (typeof box.ttlHoras === 'number' && box.ttlHoras >= 1 && box.ttlHoras <= 168)
      ? Math.round(box.ttlHoras) : ttlDias * 24;
    if (t && t < now - ttlH * 3600000) vencidas.push(code);
  }
  return vencidas;
}
