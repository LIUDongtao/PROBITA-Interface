"""Local-only adapter for the synthetic Commerce workspace."""
from contextlib import contextmanager
from typing import Literal
from xml.etree.ElementTree import ParseError
from zipfile import BadZipFile

import sync_service as sync
import psycopg
from fastapi import FastAPI, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.middleware.trustedhost import TrustedHostMiddleware

from probita_commerce.db_config import local_host, required
from probita_commerce.repository import open_repository

app = FastAPI(title="PROBITA Commerce", version="0.4", lifespan=sync.lifespan)
origins = ["http://localhost:5173", "http://127.0.0.1:5173", "http://127.0.0.1:8000"]
limit = 15 * 1024**2
base = "/commerce/analyses"
item = base + "/{aid}/opportunites/{sid}"


@app.middleware("http")
async def local_only(request: Request, call_next):
    if request.headers.get("origin") not in [None, *origins]:
        return JSONResponse({"detail": "Origine refusée."}, 403)
    if request.method == "POST":
        size = request.headers.get("content-length", "")
        if not size.isdecimal() or int(size) > limit + 65536:
            return JSONResponse({"detail": "Taille refusée (15 Mo maximum)."}, 413)
    try:
        response = await call_next(request)
    except Exception:
        return JSONResponse({"detail": "Erreur interne du service Commerce."}, 500)
    response.headers["Cache-Control"] = "no-store"
    return response


app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"],
                   allow_headers=["Content-Type"])
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])


@contextmanager
def database():
    try:
        if local_host() != "127.0.0.1" or required("POSTGRES_DB") != "probita":
            raise ValueError()
        identity = [int(required(k)) for k in ("LOCAL_TENANT_ID", "LOCAL_USER_ID")]
    except ValueError:
        raise HTTPException(503, "Configuration locale PostgreSQL incomplète ou refusée.")
    try:
        with open_repository(*identity) as repo:
            repo._permit()
            yield repo
    except (PermissionError, psycopg.errors.InsufficientPrivilege):
        raise HTTPException(403, "Accès refusé. Vérifiez le compte local et les droits RLS.")
    except psycopg.OperationalError:
        raise HTTPException(503, "PostgreSQL indisponible. Vérifiez le service et la connexion locale.")
    except psycopg.Error:
        raise HTTPException(500, "Erreur de traitement PostgreSQL.")


@app.get("/health")
def health():
    return {"ok": True}


@app.get("/health/local")
@app.get("/health/db")
def db_health():
    with database():
        return {"ok": True}


def enrich(repo, report):
    if report["rejet"]:
        return report
    signals = {s["id"]: s for s in report["signaux"]}
    for row in repo.c.execute(
        """SELECT s.id::text AS sid,h.status,h.comment,h.changed_at
           FROM signals s JOIN status_history h USING (tenant_id,business_key)
           WHERE s.tenant_id=%s AND s.analysis_id=%s AND s.signal_type='SR'
           AND s.analysis_status='OK' AND h.module_type='COMMERCE' ORDER BY h.id""",
        (repo.t, int(report["analysis_id"])),
    ):
        signal = signals[row["sid"]]
        signal["statut"] = row["status"]
        entry = row["changed_at"].isoformat(timespec="seconds") + " · " + row["status"]
        if row["comment"]:
            entry += " · " + row["comment"]
            signal["avis"] = row["comment"]
        signal.setdefault("historique", []).append(entry)
    return report


@app.post(base)
def upload(file: UploadFile, approve_changes: bool = Form(False)):
    name = file.filename or ""
    if not name.lower().endswith(".xlsx"):
        raise HTTPException(415, "Classeur .xlsx requis.")
    content = file.file.read(limit + 1)
    if len(content) > limit:
        raise HTTPException(413, "Classeur trop volumineux (15 Mo maximum).")
    with database() as repo:
        try:
            result = repo.import_file(name, content, source="LOCAL_XLSX",
                                      approve_changes=approve_changes)
        except ValueError as exc:
            if str(exc).startswith("Correction à valider"):
                raise HTTPException(409, "Des données existantes diffèrent. Validez la nouvelle version.")
            raise HTTPException(422, "Classeur refusé. Vérifiez les colonnes, les clés ERP et les doublons.")
        except (BadZipFile, ParseError, KeyError, IndexError, OSError):
            raise HTTPException(422, "Classeur Excel illisible ou incomplet.")
        sync.enqueue(repo, result["analysis_id"])
        return enrich(repo, result["report"])


@app.get(base)
def history():
    with database() as repo:
        return repo.history(500)


def read(repo, aid):
    try:
        return enrich(repo, repo.get_analysis(aid))
    except LookupError:
        raise HTTPException(404, "Analyse introuvable.")


@app.get(base + "/{aid}")
def report(aid: int):
    with database() as repo:
        return read(repo, aid)


@app.get(item)
def opportunity(aid: int, sid: int):
    with database() as repo:
        for signal in read(repo, aid)["signaux"]:
            if signal["id"] == str(sid):
                return signal
        raise HTTPException(404, "Opportunité introuvable.")


class Feedback(BaseModel):
    statut: Literal["À traiter", "En cours", "Traitée", "Écartée"]
    avis: Literal["Pertinent", "Peu pertinent"] | None = None


@app.post(item)
def feedback(aid: int, sid: int, data: Feedback):
    with database() as repo:
        repo.c.execute("SELECT pg_advisory_xact_lock(%s::bigint)", (repo.t,))
        saved = repo.c.execute(
            """INSERT INTO status_history(tenant_id,changed_by,module_type,business_key,status,comment)
               SELECT tenant_id,%s,'COMMERCE',business_key,%s,%s FROM signals
               WHERE tenant_id=%s AND analysis_id=%s AND id=%s
               AND signal_type='SR' AND analysis_status='OK' RETURNING id""",
            (repo.u, data.statut, data.avis, repo.t, aid, sid),
        ).fetchone()
        if not saved:
            raise HTTPException(404, "Opportunité introuvable.")
        sync.enqueue(repo, aid)
        sync.enqueue(repo, aid, saved["id"])
        repo._audit("SAVE", "status_history", saved["id"])
        return read(repo, aid)


@app.get("/health/cloud")
def cloud():
    return {"ok": sync.cloud_health(), "mode": "mock" if sync.enabled() else "off"}


@app.get("/sync/history")
def sync_history():
    with database() as repo:
        return repo.c.execute("""SELECT a.id::text, o.analysis_id::text, o.feedback_id IS NOT NULL AS feedback,
               a.state, a.reason, a.attempted_at FROM sync_attempts a
               JOIN sync_outbox o ON o.tenant_id=a.tenant_id AND o.id=a.task
               WHERE a.tenant_id=%s ORDER BY a.id DESC LIMIT 100""", (repo.t,)).fetchall()


@app.get("/sync/status")
def sync_status():
    with database() as repo:
        summary = repo.c.execute("""SELECT count(*) FILTER(WHERE state='pending') AS pending,
              count(*) FILTER(WHERE state='failed') AS failed,
              count(*) FILTER(WHERE state='conflict') AS conflicts,
              count(*) FILTER(WHERE state='synced') AS synced,
              max(committed_at) AS last_success,
              (SELECT reason FROM sync_attempts WHERE tenant_id=%s AND reason IS NOT NULL
               ORDER BY id DESC LIMIT 1) AS last_error
              FROM sync_outbox WHERE tenant_id=%s""", (repo.t, repo.t)).fetchone()
        reports = repo.c.execute("""WITH related AS (
            SELECT analysis_id,state,committed_at FROM sync_outbox WHERE tenant_id=%s
            UNION ALL
            SELECT s.analysis_id,o.state,o.committed_at FROM sync_outbox o
            JOIN status_history h ON h.tenant_id=o.tenant_id AND o.feedback_id=h.id
            JOIN signals s ON s.tenant_id=h.tenant_id AND s.business_key=h.business_key
            WHERE o.tenant_id=%s AND s.signal_type='SR'
        )
        SELECT a.id::text AS aid, true AS local_saved, coalesce(p.state='synced',false) AS cloud_saved,
          CASE WHEN p.id IS NULL THEN 'local'
               WHEN bool_or(r.state='conflict') THEN 'conflict'
               WHEN bool_or(r.state='failed') THEN 'failed'
               WHEN bool_or(r.state='pending') THEN 'pending'
               ELSE 'synced' END AS state, max(r.committed_at) AS last_success
        FROM analysis_runs a LEFT JOIN related r ON r.analysis_id=a.id
        LEFT JOIN sync_outbox p ON p.tenant_id=a.tenant_id AND p.analysis_id=a.id AND p.feedback_id IS NULL
        WHERE a.tenant_id=%s AND a.status='COMPLETED' AND a.parameters->>'scope'='FILE'
        GROUP BY a.id,p.id,p.state""", (repo.t, repo.t, repo.t)).fetchall()
        return dict(**summary, reports={r["aid"]: r for r in reports}, local=True,
                    running=sync.running.locked(), mode="mock" if sync.enabled() else "off")


@app.post("/sync/run")
def sync_run(retry: bool = False):
    with database() as repo:
        repo._permit(upload=True)
        if not sync.enabled():
            raise HTTPException(409, "Cloud de test désactivé.")
        if retry and not repo.c.execute("""SELECT 1 FROM sync_outbox
                    WHERE tenant_id=%s AND state='failed'""", (repo.t,)).fetchone():
            return {"processed": 0}
    return {"processed": sync.drain(force=True)}
