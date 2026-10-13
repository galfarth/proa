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
            from app.services.chat_ai import guidance

            return guidance(profile.id, payload.message)
        return result
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
