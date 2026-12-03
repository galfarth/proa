from fastapi import APIRouter, Depends, HTTPException

from app.api.routes.quotation import DB, Current, no_cache
from app.schemas.chat import ChatInput, ChatPlan
from app.services.chat import respond

router = APIRouter(tags=["chatbot"], dependencies=[Depends(no_cache)])


@router.post("/chat/messages")
def message(payload: ChatInput, db: DB, profile: Current):
    try:
        from app.services.chat_routing import interpret, is_how_to

        # The local answer always runs first: it validates the company/branch
        # scope. With explicit consent, a usage question ("como envio uma
        # proposta?") then gets guidance instead of records that merely match
        # a keyword.
        result = respond(db, profile, payload)
        if payload.use_ai and (
            result["intent"] == "UNKNOWN" or is_how_to(payload.message)
        ):
            query, fallback = interpret(
                profile.id, payload.message, profile.profile_type
            )
            if query is None:
                return fallback
            # Never accept tenant, identifiers, SQL or permissions from the model.
            if isinstance(query, ChatPlan):
                result = respond(db, profile, payload, plan=query)
            else:
                asked = payload.model_copy(update={"message": query, "context": None})
                result = respond(db, profile, asked)
                result["interpreted_query"] = query
            result["source"] = "PROA"
            result["ai_interpreted"] = True
            return result
        return result
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
