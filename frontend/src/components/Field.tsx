import { useId, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react'

type Extra = { label: string; hint?: string }

const box =
  'mt-1 block min-h-12 w-full rounded-lg border-2 border-plum/60 bg-white px-3 focus:border-plum disabled:border-plum/20 disabled:bg-box-light'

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
      <textarea id={id} rows={3} aria-describedby={hint ? `${id}-hint` : undefined} className={`${box} py-2`} {...input} />
    </Wrap>
  )
}
