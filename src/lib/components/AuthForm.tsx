'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import { authClient } from '#lib/auth/client'

type Mode = 'sign-in' | 'sign-up'

export function AuthForm() {
  const router = useRouter()
  const { data: session, isPending } = authClient.useSession()
  const [mode, setMode] = useState<Mode>('sign-in')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (session?.user) router.replace('/')
  }, [router, session])

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    const result =
      mode === 'sign-in'
        ? await authClient.signIn.email({ email, password })
        : await authClient.signUp.email({ email, password, name: name.trim() || email.split('@')[0] })
    setSubmitting(false)
    if (result.error) {
      setError(result.error.message ?? 'Authentication failed')
      return
    }
    router.replace('/')
    router.refresh()
  }

  if (isPending) {
    return <div className="mx-auto mt-32 w-full max-w-sm text-center text-sm text-zinc-500">Loading…</div>
  }

  if (session?.user) {
    return (
      <div className="mx-auto mt-32 w-full max-w-sm text-center text-sm text-zinc-400">
        Signed in as {session.user.email}
      </div>
    )
  }

  return (
    <div className="mx-auto flex min-h-[70vh] w-full max-w-sm flex-col justify-center px-4">
      <h1 className="mb-1 text-2xl font-semibold tracking-tight text-zinc-100">
        {mode === 'sign-in' ? 'Sign in' : 'Create account'}
      </h1>
      <p className="mb-8 text-sm text-zinc-500">
        {mode === 'sign-in' ? 'Welcome back to Nimeplay.' : 'Join Nimeplay in a few seconds.'}
      </p>

      <form className="flex flex-col gap-3" onSubmit={onSubmit}>
        {mode === 'sign-up' ? (
          <label className="flex flex-col gap-1.5 text-xs font-medium text-zinc-400">
            Name
            <input
              className="gloss rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none transition-colors focus:border-zinc-600"
              autoComplete="name"
              value={name}
              onChange={event => setName(event.target.value)}
              required
            />
          </label>
        ) : null}

        <label className="flex flex-col gap-1.5 text-xs font-medium text-zinc-400">
          Email
          <input
            className="gloss rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none transition-colors focus:border-zinc-600"
            type="email"
            autoComplete="email"
            value={email}
            onChange={event => setEmail(event.target.value)}
            required
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-medium text-zinc-400">
          Password
          <input
            className="gloss rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none transition-colors focus:border-zinc-600"
            type="password"
            autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
            minLength={8}
            value={password}
            onChange={event => setPassword(event.target.value)}
            required
          />
        </label>

        {error ? <p className="text-sm text-red-400">{error}</p> : null}

        <button
          type="submit"
          disabled={submitting}
          className="gloss-light mt-2 rounded-lg bg-white px-3 py-2 text-sm font-medium text-black transition-opacity disabled:opacity-50"
        >
          {submitting ? 'Please wait…' : mode === 'sign-in' ? 'Sign in' : 'Create account'}
        </button>
      </form>

      <button
        type="button"
        className="mt-6 text-sm text-zinc-400 transition-colors hover:text-zinc-100"
        onClick={() => {
          setMode(current => (current === 'sign-in' ? 'sign-up' : 'sign-in'))
          setError('')
        }}
      >
        {mode === 'sign-in' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}
      </button>
    </div>
  )
}
