import { Navigate, useLocation, useNavigate } from 'react-router'
import { Button } from '../../../components/ui/Button'
import { StatePanel } from '../../../components/feedback/StatePanel'
import { AuthFlowLayout } from '../components/AuthFlowLayout'
import { AuthStepHeader } from '../components/AuthStepHeader'
import { useAuthFlow } from '../hooks/useAuthFlow'

type SuccessScreenProps = { title: string; description: string; panelTitle: string; message: string; action: string; demonstration?: boolean }

function SuccessScreen({ title, description, panelTitle, message, action, demonstration = true }: SuccessScreenProps) {
  const navigate = useNavigate()
  const { setRecoveryEmail, setLoginNotice } = useAuthFlow()
  return <AuthFlowLayout demonstration={demonstration} appearance="editorial" className="auth-flow--state">
    <div className="auth-flow__body">
      <AuthStepHeader title={title} description={description} />
      <StatePanel type="success" title={panelTitle} message={message} />
      <Button className="auth-flow__return" onClick={() => { setRecoveryEmail(''); setLoginNotice(''); navigate('/login') }}>{action}</Button>
    </div>
  </AuthFlowLayout>
}

export function PasswordChangedPage() {
  const location = useLocation()
  if (!location.state?.recoveryUpdated) return <Navigate to="/forgot-password" replace />
  return <SuccessScreen demonstration={false} title="Senha atualizada" description="Sua nova senha foi salva com sucesso." panelTitle="Tudo certo" message="Agora você já pode entrar com a nova senha." action="Voltar ao login" />
}

export function ActivationCompletePage() {
  const location = useLocation()
  if (!location.state?.invitationAccepted) return <Navigate to="/first-access" replace />
  return <SuccessScreen demonstration={false} title="Conta ativada" description="Seu acesso ao PROA foi configurado com sucesso." panelTitle="Bem-vindo" message="Sua conta está pronta para acessar o ambiente liberado." action="Ir para o login" />
}
