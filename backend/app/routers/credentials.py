from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app import schemas
from app.db import get_session
from app.models import Credential, Job
from app.vault import encrypt

router = APIRouter(prefix="/credentials", tags=["credentials"])


async def _serialize(session: AsyncSession, c: Credential) -> schemas.CredentialOut:
    jobs = (await session.execute(select(Job.name).where(Job.credential_id == c.id))).scalars().all()
    out = schemas.CredentialOut.model_validate(c)
    out.used_by = list(jobs)
    return out


@router.get("", response_model=list[schemas.CredentialOut])
async def list_credentials(session: AsyncSession = Depends(get_session)):
    creds = (await session.execute(select(Credential).order_by(Credential.id))).scalars().all()
    return [await _serialize(session, c) for c in creds]


@router.post("", response_model=schemas.CredentialOut, status_code=201)
async def create_credential(payload: schemas.CredentialCreate, session: AsyncSession = Depends(get_session)):
    cred = Credential(
        name=payload.name,
        domain=payload.domain,
        username=payload.username,
        password_enc=encrypt(payload.password),
    )
    session.add(cred)
    await session.commit()
    await session.refresh(cred)
    return await _serialize(session, cred)


@router.patch("/{credential_id}", response_model=schemas.CredentialOut)
async def update_credential(credential_id: int, payload: schemas.CredentialUpdate, session: AsyncSession = Depends(get_session)):
    cred = await session.get(Credential, credential_id)
    if not cred:
        raise HTTPException(404, "Credential not found")
    data = payload.model_dump(exclude_unset=True)
    if "password" in data:
        cred.password_enc = encrypt(data.pop("password"))
    for k, v in data.items():
        setattr(cred, k, v)
    await session.commit()
    await session.refresh(cred)
    return await _serialize(session, cred)


@router.delete("/{credential_id}", status_code=204)
async def delete_credential(credential_id: int, session: AsyncSession = Depends(get_session)):
    cred = await session.get(Credential, credential_id)
    if not cred:
        raise HTTPException(404, "Credential not found")
    await session.delete(cred)
    await session.commit()
