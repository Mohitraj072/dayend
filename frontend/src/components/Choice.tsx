type Option<T> = { value: T; title: string; text?: string }

/** Two or more large options, of which one can be chosen. */
export function Choice<T extends string>({ name, legend, options, value, onChange, disabled }: {
  name: string
  legend: string
  options: Option<T>[]
  value: T | ''
  onChange: (value: T) => void
  disabled?: boolean
}) {
  return (
    <fieldset disabled={disabled} className="disabled:opacity-60">
      <legend className="font-semibold">{legend}</legend>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="cursor-pointer rounded-lg border-2 border-plum/30 p-3 leading-snug has-checked:border-plum has-checked:bg-box has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-plum"
          >
            <input
              type="radio" name={name} className="sr-only" required value={option.value}
              checked={value === option.value} onChange={() => onChange(option.value)}
            />
            <span className="block font-semibold">{option.title}</span>
            {option.text && <span className="text-base">{option.text}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
