"Remediation derived from immutable evidence, never from guessed commercial rules."

from decimal import Decimal

from app.services.contracts import route_reference

RULES = {
    "VALUE": (
        "VALUE_MISMATCH",
        "Valor do frete divergente",
        "CARRIER",
        (
            "Confira a condição comercial, volume e valor do CT-e. Regularize "
            "a fonte ou a associação incorreta antes de reauditar."
        ),
    ),
    "ROUTE": (
        "ROUTE_MISMATCH",
        "Rota divergente",
        None,
        (
            "Confira o contrato associado. Associação incorreta exige revisão "
            "da operação. Se os dados fiscais estiverem incorretos, a "
            "Transportadora deve regularizar o documento na origem e importar "
            "o XML atualizado."
        ),
    ),
    "CARRIER": (
        "CARRIER_MISMATCH",
        "Transportadora incompatível",
        None,
        (
            "Confira emitente, transportadora contratada e se o documento "
            "pertence à operação correta."
        ),
    ),
    "DOCUMENT_SUM": (
        "INVOICE_TOTAL_MISMATCH",
        "Total da fatura divergente",
        "CARRIER",
        (
            "Revise a composição e o total cobrado. Para faturas divergentes, "
            "o Embarcador pode devolver para correção com motivo; a "
            "Transportadora corrige e reenvia, preservando o histórico."
        ),
    ),
    "CONTRACT": (
        "INVALID_CONTRACT",
        "Contrato ausente ou inválido",
        "SHIPPER",
        (
            "Confira o vínculo e a situação do contrato. Rascunhos e contratos"
            " cancelados não permitem faturar; não ative contrato incompatível"
            " para eliminar o bloqueio."
        ),
    ),
    "VALIDITY": (
        "OUTSIDE_CONTRACT_PERIOD",
        "Emissão fora da vigência",
        None,
        (
            "Compare emissão e vigência. Confira a associação e regularize a "
            "fonte incorreta; não altere datas fiscais no PROA."
        ),
    ),
    "DOCUMENT_STATUS": (
        "INVALID_DOCUMENT_STATUS",
        "Situação documental inválida",
        "CARRIER",
        (
            "Documento cancelado ou substituído não pode ser faturado. "
            "Regularize na origem e apresente o documento válido, preservando "
            "o histórico."
        ),
    ),
    "DUPLICATE": (
        "DUPLICATE_CTE",
        "CT-e duplicado",
        "CARRIER",
        (
            "Revise as chaves dos documentos desta fatura e solicite correção "
            "da composição. Não gere outra cobrança para o mesmo CT-e."
        ),
    ),
    "BILLING_LINK": (
        "INVALID_BILLING_LINK",
        "Vínculo de faturamento incompatível",
        "SHIPPER",
        (
            "Confira a composição e o vínculo único do CT-e. Um documento não "
            "pode pertencer a duas cobranças."
        ),
    ),
    "COMPANY": (
        "COMPANY_MISMATCH",
        "Empresa ou filial incompatível",
        "SHIPPER",
        (
            "Confira Embarcador e filiais da operação, contrato e cobrança "
            "antes de corrigir o vínculo."
        ),
    ),
    "UNIT": (
        "UNIT_MISMATCH",
        "Unidade de medida incompatível",
        None,
        (
            "Confira as unidades no XML e no contrato. Não há conversão "
            "automática; regularize a fonte incorreta."
        ),
    ),
    "VOLUME": (
        "INVALID_VOLUME",
        "Volume fora do contrato",
        None,
        (
            "Confira o volume documental e o contratado. Identifique se há "
            "erro no documento ou na associação."
        ),
    ),
    "ACCEPTED_PROPOSAL": (
        "ACCEPTED_PROPOSAL_MISMATCH",
        "Condição comercial incompatível",
        "SHIPPER",
        (
            "Compare contrato e proposta aceita. Preserve a decisão comercial "
            "e registre a regularização antes de reauditar."
        ),
    ),
    "PRICING_BASIS": (
        "UNDEFINED_PRICING_BASIS",
        "Base de cálculo não definida para este CT-e",
        "SHIPPER",
        (
            "Confira condição e volume. Total parcial exige regra explícita de"
            " rateio; preço por viagem exige quantidade de viagens. Acorde a "
            "base comercial antes de reauditar. Esta versão não altera "
            "condições de contratos ativos nem presume rateio."
        ),
    ),
}


PASSED_TITLES = {
    "VALUE": "Valor do frete conforme",
    "ROUTE": "Rota compatível",
    "CARRIER": "Transportadora compatível",
    "DOCUMENT_SUM": "Total da fatura conforme",
    "CONTRACT": "Contrato válido",
    "VALIDITY": "Emissão dentro da vigência",
    "DOCUMENT_STATUS": "Situação documental válida",
    "DUPLICATE": "Sem duplicidade de CT-e",
    "BILLING_LINK": "Vínculo de faturamento válido",
    "COMPANY": "Empresa e filial compatíveis",
    "UNIT": "Unidade de medida compatível",
    "VOLUME": "Volume compatível com o contrato",
    "ACCEPTED_PROPOSAL": "Condição comercial preservada",
    "PRICING_BASIS": "Condição de cobrança definida",
}


def explain(audit, item):
    evidence = audit.evidence
    doc = next(
        (d for d in evidence.get("documents", []) if d["id"] == str(item.cte_id)), {}
    )
    contract = next(
        (c for c in evidence.get("contracts", []) if c["id"] == doc.get("contract_id")),
        {},
    )
    imported, snapshot = doc.get("imported_data") or {}, contract.get("snapshot") or {}
    classification, title, party, guidance = RULES[item.rule]
    expected, actual = "Condição contratual válida", item.description
    basis = {
        "TOTAL": "Valor total",
        "PER_TON": "Preço por tonelada",
        "PER_TRIP": "Preço por viagem",
    }.get(contract.get("pricing_basis"), "Não informada")

    def brl(value):
        if value is None:
            return "não definido"
        return "R$ " + format(Decimal(value), ",.2f").translate(
            str.maketrans(".,", ",.")
        )

    def quantity(value):
        return (
            format(Decimal(value).normalize(), "f").replace(".", ",")
            if value
            else "não informado"
        )

    document_unit = imported.get("unit") or "(unidade não informada)"
    contract_unit = snapshot.get("unit") or "(unidade não informada)"
    volume = f"{quantity(doc.get('volume'))} {document_unit}"
    contracted_volume = f"{quantity(contract.get('contracted_volume'))} {contract_unit}"
    if contract.get("pricing_basis") == "PER_TON":
        calculation = (
            f"Preço contratado: {brl(contract.get('price_per_ton'))}/t. "
            f"Volume deste CT-e: {volume}."
        )
    else:
        calculation = f"{basis}: {brl(contract.get('freight_value'))}."
    if item.rule == "ROUTE":
        if imported.get("document_classification") == "DEMONSTRATION_ONLY":
            guidance = (
                "A evidência preservada nesta análise é um registro de "
                "demonstração, sem comprovação fiscal. Para validar uma operação "
                "real, apresente o XML fiscal original correspondente e confirme "
                "sua associação ao contrato. Preserve o registro atual e execute "
                "nova auditoria após a regularização documental."
            )
        # Display exactly the reference evaluated by the rule. Commercial names
        # (e.g. COAGRIL) do not replace immutable municipality evidence (Unaí/MG).
        expected = " → ".join(
            route_reference(snapshot, k) or "Não informado"
            for k in ["origin", "destination"]
        )
        actual = " → ".join(
            imported.get(k) or "Não informado" for k in ["origin", "destination"]
        )
        labels = " → ".join(
            snapshot.get(k) or "Não informado" for k in ["origin", "destination"]
        )
        if labels != expected:
            calculation = (
                f"Rota comercial: {labels}. Referência de conferência: {expected}."
            )
            guidance += (
                f" A comparação usa a referência contratada {expected}; "
                "o nome do estabelecimento não comprova seu município. "
                "Correções posteriores no cadastro não reescrevem o contrato "
                "nem a evidência desta análise."
            )
    elif item.rule in {"VALUE", "DOCUMENT_SUM"}:
        expected, actual = str(item.expected_value), str(item.actual_value)
    elif item.rule == "PRICING_BASIS":
        if item.passed:
            title = "Condição de cobrança definida"
            expected, actual = calculation, calculation
        elif contract.get("pricing_basis") == "TOTAL":
            title = "Valor não definido para o volume deste CT-e"
            expected = f"Valor acordado para a entrega de {volume}"
            actual = (
                f"O contrato prevê {brl(contract.get('freight_value'))} "
                f"para {contracted_volume}. Este CT-e informa {volume}."
            )
            guidance = (
                "Confirme a associação deste CT-e ao contrato. Se estiver correta, "
                "solicite ao responsável pelo contrato uma condição de cobrança "
                "para entregas parciais (regra de rateio). O total não pode ser "
                "dividido automaticamente. Reexecute a auditoria após regularizar "
                "a condição contratual."
            )
        elif contract.get("pricing_basis") == "PER_TRIP":
            expected = "Preço e quantidade de viagens definidos para este CT-e"
            actual = (
                "O contrato cobra por viagem, mas não define o cálculo deste documento."
            )
        else:
            expected = "Condição de cobrança definida para este CT-e"
            actual = (
                "O contrato não informa uma base válida para calcular esta cobrança."
            )
    elif (
        item.rule == "ACCEPTED_PROPOSAL"
        and snapshot.get("contracting_method") == "DIRECT"
    ):
        guidance = (
            "Compare o contrato com as condições da contratação direta "
            "registradas pelo embarcador. Preserve a autoria e a justificativa; "
            "regularize a condição comercial antes de reauditar."
        )
    elif item.rule == "VALIDITY":
        expected = " a ".join(
            contract.get(k) or "Não informado" for k in ["valid_from", "valid_until"]
        )
        actual = doc.get("issue_date", "Não informada")
    elif item.rule == "DOCUMENT_STATUS":
        expected, actual = (
            "Documento registrado",
            {
                "CANCELLED": "Cancelado",
                "REPLACED": "Substituído",
                "REGISTERED": "Registrado",
            }.get(doc.get("status"), doc.get("status", "Não informado")),
        )
    elif item.rule == "CONTRACT":
        expected, actual = (
            "Contrato operacional não cancelado",
            (
                contract.get("number", "Contrato ausente")
                + " • "
                + contract.get("status", "Situação não preservada na análise antiga")
            )
            if contract
            else "Contrato ausente na evidência",
        )
    elif item.rule == "UNIT":
        expected, actual = (
            snapshot.get("unit") or "Não informada",
            imported.get("unit") or "Não informada",
        )
    elif item.rule == "VOLUME":
        expected, actual = (
            contract.get("contracted_volume", "Não informado"),
            doc.get("volume", "Não informado"),
        )
    elif item.rule == "CARRIER":
        expected, actual = (
            contract.get("carrier_name")
            or snapshot.get("carrier_name")
            or "Nome não preservado nesta análise",
            imported.get(
                "issuer_tax_id",
                imported.get("carrier_tax_id", "Emitente não preservada nesta análise"),
            ),
        )
    elif item.rule == "DUPLICATE":
        expected = "Uma ocorrência por chave de acesso"
        actual = "; ".join(
            f"CT-e {d['number']}: {d.get('access_key') or 'Sem chave'}"
            for d in evidence.get("documents", [])
        )
    difference = (
        str(Decimal(str(item.actual_value)) - Decimal(str(item.expected_value)))
        if item.actual_value is not None and item.expected_value is not None
        else None
    )
    if item.passed:
        title = PASSED_TITLES[item.rule]
        guidance = "Verificação conforme; nenhuma correção necessária neste item."
    return dict(
        classification=classification,
        title=title,
        expected_data=expected,
        actual_data=actual,
        difference=difference,
        severity="HIGH" if item.blocking else "LOW",
        suggested_responsible_party=party,
        resolution_guidance=guidance,
        impact="Impede aprovar esta fatura; impacto financeiro não calculável."
        if item.blocking and difference is None
        else "Diferença entre valor cobrado e esperado."
        if item.blocking
        else "Verificação conforme.",
        contract_id=doc.get("contract_id"),
        cte_number=doc.get("number"),
        calculation_basis=calculation,
    )
