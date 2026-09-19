# PROA — Figma Map

## Official file

Name:

`PROA — Protótipo Final TCC`

File key:

`3sTAHtR8M4jTfuAKDDvKXa`

Primary prototype flow:

`V2 LIVE`

Official starting point:

`145:5302 — AUTH-01 — Login — LIVE`

Prototype URL:

https://www.figma.com/proto/3sTAHtR8M4jTfuAKDDvKXa/PROA-%E2%80%94-Prot%C3%B3tipo-Final-TCC?node-id=145-5302&starting-point-node-id=145%3A5302

---

# Figma implementation rules

Only LIVE frames should be treated as primary application references.

Legacy/non-LIVE frames may still exist in the file and should not be used
unless explicitly requested.

Before implementing a screen with Codex:

1. Call the Figma MCP.
2. Get the design context.
3. Get/inspect the screenshot.
4. Inspect available image/SVG assets.
5. Implement.
6. Compare rendered application with Figma.

Do not derive a complete screen only from this document.

This document is a frame map, not a replacement for Figma design context.

---

# Authentication

| Node       | Screen              |
| ---------- | ------------------- |
| `145:5302` | Login               |
| `145:5347` | Recuperar senha     |
| `145:5375` | Código de validação |
| `145:5413` | Redefinir senha     |
| `145:5441` | Senha alterada      |
| `145:5465` | Primeiro acesso     |
| `145:5493` | Ativação concluída  |
| `145:5517` | Carregamento        |

## Login

Official node:

`145:5302 — AUTH-01 — Login — LIVE`

Natural dimensions:

`1600 × 871`

Main structure:

- left hero area: 1018 × 871;
- right authentication area: 582 × 871;
- login card: 516 × 822.

The login contains:

- real port/ship photograph;
- PROA brand;
- freight intelligence headline;
- four benefits;
- email;
- password;
- remember me;
- forgot password;
- login button;
- carrier access;
- security information.

The original Figma assets should be used where available.

---

# Embarcador

| Node       | Screen                   |
| ---------- | ------------------------ |
| `145:5541` | Dashboard                |
| `145:5599` | Demandas e Bids          |
| `145:5677` | Nova demanda — Operação  |
| `145:5705` | Nova demanda — Comercial |
| `145:5735` | Publicar Bid             |
| `145:5806` | Detalhe da demanda       |
| `145:5860` | Propostas recebidas      |
| `145:5936` | Contratos                |
| `145:6001` | Detalhe do contrato      |
| `145:6063` | CT-es                    |
| `145:6137` | Detalhe do CT-e          |
| `145:6202` | Faturas                  |
| `145:6277` | Detalhe da fatura        |
| `145:6352` | Auditorias               |
| `145:6415` | Detalhe da auditoria     |
| `145:6473` | Pendências               |
| `145:6537` | Detalhe da pendência     |
| `145:6588` | Transportadoras          |
| `145:6693` | Perfil da transportadora |

---

# Transportadora

| Node       | Screen                  |
| ---------- | ----------------------- |
| `145:6783` | Dashboard               |
| `145:6863` | Oportunidades           |
| `145:6941` | Detalhe da oportunidade |
| `145:6995` | Enviar proposta         |
| `145:7025` | Minhas propostas        |
| `145:7103` | Contratos               |
| `145:7168` | Documentos              |
| `145:7242` | Pendências              |
| `145:7306` | Empresa                 |

## Important

Some Transportadora frames may contain legacy Embarcador content in the topbar
or inherited actions.

Do NOT intentionally reproduce those inconsistencies.

Transportadora must have:

- Transportadora role;
- transportadora user/company context;
- carrier-specific actions.

For example:

The Transportadora should not see an Embarcador action such as:

`Nova demanda`

in a context where the carrier is only supposed to view opportunities and
submit proposals.

---

# Intelligence

| Node        | Screen                        |
| ----------- | ----------------------------- |
| `145:7396`  | Análise preditiva             |
| `145:7474`  | Piso Mínimo ANTT              |
| `145:7502`  | Prospecção de transportadoras |
| `145:7607`  | Chatbot PROA                  |
| `163:10943` | Resultado Piso Mínimo         |

---

# Administration

| Node        | Screen                   |
| ----------- | ------------------------ |
| `145:7658`  | Usuários                 |
| `145:7780`  | Editar usuário           |
| `145:7877`  | Perfis e permissões      |
| `145:8007`  | Empresas e filiais       |
| `145:8129`  | Configuração operacional |
| `145:8219`  | Integrações              |
| `145:8311`  | Logs                     |
| `145:8439`  | Ajuda e suporte          |
| `145:8537`  | Meu perfil               |
| `145:8578`  | Notificações             |
| `146:10513` | Trocar perfil            |

---

# Application states

| Node       | Screen           |
| ---------- | ---------------- |
| `145:8625` | Lista vazia      |
| `145:8655` | Sem resultados   |
| `145:8685` | Carregamento     |
| `145:8715` | Erro             |
| `145:8745` | Sucesso          |
| `145:8775` | Permissão negada |

---

# Additional Transportadora details

| Node        | Screen               |
| ----------- | -------------------- |
| `152:10842` | Detalhe do contrato  |
| `152:11175` | Detalhe do documento |
| `152:11491` | Detalhe da pendência |

---

# Login motion

| Node        | Screen                   |
| ----------- | ------------------------ |
| `160:10792` | Login — Movimento — LIVE |

This frame belongs to the login animation/motion flow.

The static screen `145:5302` remains the official primary login reference.

---

# Core visual language

Main characteristics:

- dark navy sidebar;
- light application background;
- white cards;
- blue primary actions;
- cyan accent;
- rounded corners;
- subtle borders;
- restrained shadows;
- information-dense but clean tables;
- clear status badges;
- contextual filter drawers;
- Inter typography.

Do not redesign this visual language without explicit instruction.
