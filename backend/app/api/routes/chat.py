from fastapi import APIRouter, Depends, HTTPException

from app.api.routes.quotation import DB, Current, no_cache
from app.schemas.chat import ChatInput
from app.services.chat import respond

router = APIRouter(tags=["chatbot"], dependencies=[Depends(no_cache)])


@router.post("/chat/messages")
def message(payload: ChatInput, db: DB, profile: Current):
    try:
        return respond(db, profile, payload)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
