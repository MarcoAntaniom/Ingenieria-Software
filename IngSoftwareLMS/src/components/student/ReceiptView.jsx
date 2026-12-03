import { useQueryClient } from '@tanstack/react-query'
import { COMPROBANTES_KEY } from '../../features/entregas/useEntregas'
import { formatDateTime } from '../../lib/format'
import { Alert } from '../feedback/Alert'
import { MockBanner } from '../feedback/MockBanner'

export function ReceiptView({ receiptId, onBack }) {
  const queryClient = useQueryClient()
  const receipt = queryClient.getQueryData([...COMPROBANTES_KEY, String(receiptId)])

  return (
    <section aria-labelledby="receipt-title" className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-[#1F2937]" id="receipt-title">Comprobante de entrega</h1>
        <button className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#0B4F6C]" onClick={onBack} type="button">Volver a pendientes</button>
      </header>

      {!receipt ? (
        <Alert variant="warning">
          Este comprobante solo está disponible justo después de confirmar el envío. El servidor aún no ofrece una
          consulta posterior de comprobantes.
        </Alert>
      ) : (
        <>
          {receipt.isMock && <MockBanner />}
          <div className="rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs">
            <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-xs font-semibold text-[#64748B]">Tarea</dt><dd className="break-words font-bold text-[#1F2937]">{receipt.tarea}</dd></div>
              <div><dt className="text-xs font-semibold text-[#64748B]">Estudiante</dt><dd className="break-words font-bold text-[#1F2937]">{receipt.estudiante}</dd></div>
              <div><dt className="text-xs font-semibold text-[#64748B]">Archivo</dt><dd className="break-all font-bold text-[#1F2937]">{receipt.archivo ? String(receipt.archivo).split('/').pop() : 'No disponible'}</dd></div>
              <div><dt className="text-xs font-semibold text-[#64748B]">Estado</dt><dd className="font-bold text-[#1F2937]">{receipt.estado}</dd></div>
              <div><dt className="text-xs font-semibold text-[#64748B]">Fecha y hora oficial</dt><dd className="font-bold text-[#1F2937]">{formatDateTime(receipt.timestamp_oficial)}</dd></div>
              <div><dt className="text-xs font-semibold text-[#64748B]">Fuera de plazo</dt><dd className="font-bold text-[#1F2937]">{receipt.es_fuera_de_plazo ? 'Sí' : 'No'}</dd></div>
            </dl>
            <button className="mt-4 rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#0B4F6C]" onClick={() => window.print()} type="button">Imprimir</button>
          </div>
        </>
      )}
    </section>
  )
}
