import { Link } from 'react-router'
import { LogoMark } from '../components/logo'

export function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-indigo-100 via-white to-violet-100 px-4">
      <div className="max-w-md text-center">
        <LogoMark className="mx-auto h-12 w-12" />
        <p className="mt-6 font-display text-7xl font-bold text-indigo-600">404</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Page not found</h1>
        <p className="mt-2 text-slate-600">There is nothing at this address.</p>
        <Link
          to="/"
          className="mt-8 inline-flex rounded-lg bg-indigo-600 px-5 py-2.5 font-semibold text-white shadow-sm hover:bg-indigo-700"
        >
          Back to events
        </Link>
      </div>
    </main>
  )
}
