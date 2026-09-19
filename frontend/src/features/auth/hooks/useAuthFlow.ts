import { useOutletContext } from 'react-router'

type AuthFlowContext = {
  recoveryEmail: string
  setRecoveryEmail: (value: string) => void
  loginNotice: string
  setLoginNotice: (value: string) => void
}

export function useAuthFlow() {
  return useOutletContext<AuthFlowContext>()
}
