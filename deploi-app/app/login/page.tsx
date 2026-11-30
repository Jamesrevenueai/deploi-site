import { AuthView } from './AuthView'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Sign in' }

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <AuthView mode="signin" sp={await searchParams} />
}
