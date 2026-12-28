import { useAuth, type Role } from '../auth/AuthProvider'

const text: Record<Role, { title: string; body: string }> = {
  customer: { title: 'No deals yet', body: 'When a bakery near you lists food, it will show up here.' },
  owner: { title: 'Your shop is not set up yet', body: 'Soon you will add your bakery here and list what is left at closing.' },
  admin: { title: 'No bakeries waiting', body: 'New bakeries will appear here for you to approve.' },
}

/** First screen after login. Stages 3, 4 and 6 replace this with the real pages. */
export function Home({ role }: { role: Role }) {
  const { state } = useAuth()
  if (state.status !== 'signedIn') return null
  const firstName = state.profile.full_name.split(' ')[0]
  return (
    <main className="mx-auto max-w-6xl px-5 py-12">
      <h1 className="text-4xl">{firstName ? `Hello, ${firstName}` : 'Hello'}</h1>
      <section className="mt-8 rounded-lg bg-box-light px-6 py-10">
        <h2 className="text-2xl">{text[role].title}</h2>
        <p className="mt-2">{text[role].body}</p>
      </section>
    </main>
  )
}
