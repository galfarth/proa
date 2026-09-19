import { useState } from 'react'
import { Outlet } from 'react-router'

export function AuthFlowRoutes() {
  const [recoveryEmail, setRecoveryEmail] = useState('')
  const [loginNotice, setLoginNotice] = useState('')
  // Only non-secret UI context is shared. Passwords and codes stay in their pages.
  return <Outlet context={{ recoveryEmail, setRecoveryEmail, loginNotice, setLoginNotice }} />
}
