from fastapi import APIRouter, Depends, HTTPException

from app.api.routes.quotation import DB, Current, no_cache
from app.schemas.chat import ChatInput
from app.services.chat import respond

router = APIRouter(tags=["chatbot"], dependencies=[Depends(no_cache)])


@router.post("/chat/messages")
def message(payload: ChatInput, db: DB, profile: Current):
    try:
        result = respond(db, profile, payload)
        if result["intent"] == "UNKNOWN" and payload.use_ai:
            from app.services.chat_routing import interpret

            query, fallback = interpret(profile.id, payload.message)
            if query is None:
                return fallback
            # Never accept tenant, identifiers, SQL or permissions from the model.
            result = respond(db, profile, payload.model_copy(update={"message": query}))
            result["source"] = "PROA"
            result["interpreted_query"] = query
            result["ai_interpreted"] = True
            return result
        return result
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
