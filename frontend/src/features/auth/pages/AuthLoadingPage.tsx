import { useCallback } from 'react'
import { useNavigate } from 'react-router'
import { AuthFlowLayout } from '../components/AuthFlowLayout'
import { AuthStepHeader } from '../components/AuthStepHeader'
import { AuthLoadingState } from '../components/AuthLoadingState'
import { useAuthFlow } from '../hooks/useAuthFlow'

export function AuthLoadingPage() {
  const navigate = useNavigate()
  const { setLoginNotice } = useAuthFlow()
  const complete = useCallback(() => {
    setLoginNotice('Demonstração concluída. Nenhuma sessão foi iniciada.')
    navigate('/login', { replace: true })
  }, [navigate, setLoginNotice])
  return <AuthFlowLayout appearance="editorial" className="auth-flow--state auth-flow--loading">
    <div className="auth-flow__body">
      <AuthStepHeader title="Preparando seu ambiente" description="Estamos carregando as informações e permissões do seu perfil." />
      <AuthLoadingState onComplete={complete} />
      <p className="auth-flow__security-note">Conexão segura • Não feche esta janela</p>
    </div>
  </AuthFlowLayout>
}
