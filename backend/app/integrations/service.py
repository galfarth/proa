"""Bounded process-local cache, request coalescing and public-provider budgets."""

from collections import OrderedDict, deque
from threading import Lock
from time import monotonic

import httpx
from fastapi import HTTPException

from app.integrations.providers import (
    BrasilCompany,
    BrasilPostalCode,
    LookupData,
    Provider,
    ProviderFailure,
    ViaPostalCode,
)


class LookupService:
    def __init__(self, providers: dict[str, tuple[Provider, ...]] | None = None):
        self.providers = providers or {
            "postal-code": (BrasilPostalCode(), ViaPostalCode()),
            "cnpj": (BrasilCompany(),),
        }
        self.cache: OrderedDict[tuple, tuple[float, LookupData | int]] = OrderedDict()
        self.lock = Lock()
        self.stripes = [Lock() for _ in range(32)]
        self.cooldowns: dict[str, float] = {}
        self.budgets: OrderedDict[str, deque] = OrderedDict()

    def budget(self, key: str, limit: int) -> bool:
        now = monotonic()
        with self.lock:
            calls = self.budgets.setdefault(key, deque())
            self.budgets.move_to_end(key)
            while calls and calls[0] <= now - 60:
                calls.popleft()
            if len(self.budgets) > 4096:
                self.budgets.popitem(last=False)
            if len(calls) >= limit:
                return False
            calls.append(now)
            return True

    def lookup(self, kind: str, value: str, actor: str) -> LookupData:
        key = (kind, value)
        if not self.budget("user:" + actor, 30):
            raise HTTPException(
                429,
                "Aguarde para consultar novamente. Pode preencher manualmente.",
                headers={"Retry-After": "60"},
            )
        with self.stripes[hash(key) % len(self.stripes)]:
            with self.lock:
                entry = self.cache.get(key)
            if entry and entry[0] > monotonic():
                return self.result(entry[1])
            statuses = []
            result: LookupData | int = 503
            for provider in self.providers[kind]:
                if self.cooldowns.get(
                    provider.name, 0
                ) > monotonic() or not self.budget("provider:" + provider.name, 60):
                    statuses.append(503)
                    continue
                try:
                    result = provider.lookup(value)
                    break
                except ProviderFailure as exc:
                    statuses.append(exc.status)
                    if exc.retry_after:
                        self.cooldowns[provider.name] = monotonic() + exc.retry_after
                except (httpx.HTTPError, ValueError, TypeError, KeyError):
                    statuses.append(503)
            else:
                result = 404 if statuses and all(s == 404 for s in statuses) else 503
            ttl = (
                (86400 if kind == "postal-code" else 3600)
                if isinstance(result, LookupData)
                else (60 if result == 404 else 15)
            )
            with self.lock:
                self.cache[key] = (monotonic() + ttl, result)
                self.cache.move_to_end(key)
                if len(self.cache) > 1024:
                    self.cache.popitem(last=False)
            return self.result(result)

    @staticmethod
    def result(value: LookupData | int) -> LookupData:
        if isinstance(value, int):
            message = (
                "Cadastro não encontrado."
                if value == 404
                else "Consulta externa indisponível."
            )
            raise HTTPException(value, message + " Você pode preencher manualmente.")
        return value.model_copy()


service = LookupService()
