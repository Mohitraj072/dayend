import { useId, type InputHTMLAttributes } from 'react'

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }

export function Field({ label, hint, ...input }: Props) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="font-semibold">{label}</label>
      <input
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="mt-1 block min-h-12 w-full rounded-lg border-2 border-plum/60 bg-white px-3 focus:border-plum"
        {...input}
      />
      {hint && <p id={`${id}-hint`} className="mt-1 text-base text-plum-soft">{hint}</p>}
    </div>
  )
}
