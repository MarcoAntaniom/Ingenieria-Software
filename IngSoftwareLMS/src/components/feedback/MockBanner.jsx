// Aviso visible de datos ficticios (fase provisoria de pruebas).
export function MockBanner({ reason, className = '' }) {
  return (
    <div
      className={`flex items-start gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E] ${className}`}
      role="status"
    >
      <span aria-hidden="true" className="material-symbols-outlined text-base">science</span>
      <p>
        <strong>Datos de ejemplo (modo de pruebas).</strong> El servidor no entregó esta información
        {reason ? ` (${reason})` : ''}; se muestran datos ficticios y nada se guarda en el servidor.
      </p>
    </div>
  )
}
