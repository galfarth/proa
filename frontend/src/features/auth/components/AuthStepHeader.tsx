import { useEffect, useRef } from 'react'

export function AuthStepHeader({ title, description }: { title: string; description: string }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])
  return <header className="auth-step-header">
    <h1 id="auth-title" ref={heading} tabIndex={-1}>{title}</h1>
    <p>{description}</p>
  </header>
}
