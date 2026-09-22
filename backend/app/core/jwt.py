from functools import lru_cache
from uuid import UUID

import jwt
from jwt import PyJWKClient
from jwt.exceptions import PyJWKClientConnectionError, PyJWKClientError, PyJWTError


class InvalidAccessToken(Exception):
    pass


class IdentityProviderUnavailable(Exception):
    pass


class SupabaseJWTVerifier:
    """Only trust this project's asymmetric signing keys and authenticated audience."""

    def __init__(self, supabase_url: str):
        self.issuer = supabase_url.rstrip("/") + "/auth/v1"
        self.jwks = PyJWKClient(
            self.issuer + "/.well-known/jwks.json", lifespan=300, timeout=5
        )

    def verify(self, token: str) -> UUID:
        try:
            if len(token) > 16384:
                raise InvalidAccessToken
            header = jwt.get_unverified_header(token)
            if header.get("alg") not in {"ES256", "RS256"} or not header.get("kid"):
                raise InvalidAccessToken
            key = self.jwks.get_signing_key_from_jwt(token)
            if key.algorithm_name != header["alg"]:
                raise InvalidAccessToken
            claims = jwt.decode(
                token,
                key.key,
                algorithms=["ES256", "RS256"],
                audience="authenticated",
                issuer=self.issuer,
                options={"require": ["exp", "iat", "sub", "iss", "aud", "role"]},
                leeway=10,
            )
            if claims["role"] != "authenticated":
                raise InvalidAccessToken
            return UUID(claims["sub"])
        except PyJWKClientConnectionError:
            raise IdentityProviderUnavailable from None
        except (PyJWTError, PyJWKClientError, ValueError, TypeError, KeyError):
            raise InvalidAccessToken from None


@lru_cache(maxsize=4)
def get_jwt_verifier(supabase_url: str) -> SupabaseJWTVerifier:
    return SupabaseJWTVerifier(supabase_url)
