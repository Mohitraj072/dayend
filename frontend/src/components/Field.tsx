import { useId, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react'

type Extra = { label: string; hint?: string }

const box =
  'mt-1.5 block min-h-13 w-full rounded-2xl border border-plum/45 bg-white px-4 transition-colors hover:border-plum focus:border-plum disabled:border-line disabled:bg-mist'

function Wrap({ id, label, hint, children }: Extra & { id: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="font-semibold">{label}</label>
      {children}
      {hint && <p id={`${id}-hint`} className="mt-1 text-base leading-snug text-plum-soft">{hint}</p>}
    </div>
  )
}

export function Field({ label, hint, ...input }: InputHTMLAttributes<HTMLInputElement> & Extra) {
  const id = useId()
  return (
    <Wrap id={id} label={label} hint={hint}>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} className={box} {...input} />
    </Wrap>
  )
}

export function TextArea({ label, hint, ...input }: TextareaHTMLAttributes<HTMLTextAreaElement> & Extra) {
  const id = useId()
  return (
    <Wrap id={id} label={label} hint={hint}>
      <textarea id={id} rows={3} aria-describedby={hint ? `${id}-hint` : undefined} className={`${box} py-3`} {...input} />
    </Wrap>
  )
}
