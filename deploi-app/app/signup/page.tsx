import { AuthView } from '../login/AuthView'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Create your account' }

/** Self sign-up: the same one-time email link as sign-in, worded for a new customer; a new account continues at /start. */
export default async function Signup({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <AuthView mode="signup" sp={await searchParams} />
}
