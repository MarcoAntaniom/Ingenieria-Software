import { Dialog } from './ui/Dialog'
import { Button } from './ui/Button'

export function InteractionModal({ course, isOpen, onClose }) {
  if (!course) return null

  return (
    <Dialog
      description={course.title}
      footer={<Button onClick={onClose} size="sm" variant="primary">Cerrar</Button>}
      onClose={onClose}
      open={isOpen}
      subtitle={`${course.code} · Sección ${course.section ?? '—'}`}
      title="Foros y consultas"
    >
      <p className="rounded-xl border border-dashed border-[#CBD5E1] p-5 text-center text-xs text-[#64748B]">
        Los endpoints de comunicación documentados no están montados en el backend actual.
      </p>
    </Dialog>
  )
}
