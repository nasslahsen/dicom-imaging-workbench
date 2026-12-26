import { Modal } from '@/components/ui/Modal'
import { useT } from '@/i18n'

export function HelpDialog({ onClose }: { onClose: () => void }) {
  const g = useT().workspace.guide
  return (
    <Modal title={g.title} onClose={onClose}>
      <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-ink/80">
        {g.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <h3 className="mb-2 mt-6 text-sm font-semibold">{g.keys}</h3>
      <dl className="divide-y divide-ink/10 text-[13px]">
        {g.keyList.map(([keys, action]) => (
          <div key={keys} className="flex items-baseline justify-between gap-6 py-1.5">
            <dt className="whitespace-nowrap font-mono text-xs text-ink">{keys}</dt>
            <dd className="text-right text-ink/70">{action}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  )
}
