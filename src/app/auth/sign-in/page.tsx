import type { Metadata } from 'next'
import { AuthForm } from '#lib/components/AuthForm'

export const metadata: Metadata = { title: 'Sign In' }

export default function SignInPage() {
  return <AuthForm />
}
