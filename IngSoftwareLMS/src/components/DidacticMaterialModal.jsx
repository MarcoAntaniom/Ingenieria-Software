import { Dialog } from './ui/Dialog'
import { Button } from './ui/Button'

export function DidacticMaterialModal({ course, isOpen, onClose }) {
  if (!course) return null

  return (
    <Dialog
      description={course.title}
      footer={<Button onClick={onClose} size="sm" variant="primary">Cerrar</Button>}
      onClose={onClose}
      open={isOpen}
      subtitle={`${course.code} · Sección ${course.section ?? '—'}`}
      title="Material didáctico"
    >
      <p className="rounded-xl border border-dashed border-[#CBD5E1] p-5 text-center text-xs text-[#64748B]">
        El backend actual no ofrece un endpoint para consultar materiales de esta asignatura.
      </p>
    </Dialog>
  )
}
