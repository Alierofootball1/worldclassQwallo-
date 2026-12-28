import os
import re
import shutil
import hashlib
import hmac
import secrets
from datetime import datetime, date
from typing import Optional
import jwt
try:
    import cloudinary
    import cloudinary.uploader
except ImportError:  # Local uploads remain available when Cloudinary is not configured.
    cloudinary = None
from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, Form, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import StreamingResponse, FileResponse, JSONResponse, Response
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from sqlalchemy import create_engine, Column, Integer, String, Date, DateTime, ForeignKey, Text, inspect, text
from sqlalchemy.orm import sessionmaker, declarative_base, relationship, Session

from pdf_cards import build_afa_id_pdf

PUBLIC_SITE_URL = os.getenv("PUBLIC_SITE_URL", "https://worldclassqwallo.onrender.com").rstrip("/")
SQLALCHEMY_DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./alierofootball.db")
if SQLALCHEMY_DATABASE_URL.startswith("postgres://"):
    SQLALCHEMY_DATABASE_URL = SQLALCHEMY_DATABASE_URL.replace("postgres://", "postgresql://", 1)

connect_args = {"check_same_thread": False} if SQLALCHEMY_DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000)
    return f"pbkdf2${salt}${dk.hex()}"

def verify_password(plain_password: str, stored_hash: str) -> bool:
    if not stored_hash or not stored_hash.startswith("pbkdf2$"):
        return False
    try:
        _, salt, hex_hash = stored_hash.split("$", 2)
        dk = hashlib.pbkdf2_hmac("sha256", plain_password.encode("utf-8"), salt.encode("utf-8"), 100_000)
        return hmac.compare_digest(dk.hex(), hex_hash)
    except Exception:
        return False

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(60), unique=True, index=True, nullable=False)
    full_name = Column(String(120), nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(50), nullable=False, default="Registration Administrator")
    club_id = Column(Integer, ForeignKey("clubs.id"), nullable=True)
    is_active = Column(Integer, default=1)

class Club(Base):
    __tablename__ = "clubs"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), unique=True, nullable=False)
    code = Column(String(5), unique=True, nullable=False)
    category_scope = Column(String(20), default="Both")
    location = Column(String(120), default="Kebbi State")
    founded_year = Column(String(20), default="Unverified")
    history = Column(Text, default="")
    achievements = Column(Text, default="")
    logo_path = Column(String(255), nullable=True)
    is_suspended = Column(Integer, default=0)
    players = relationship("Player", back_populates="club")

class Player(Base):
    __tablename__ = "players"
    id = Column(Integer, primary_key=True, index=True)
    registration_number = Column(String(25), unique=True, index=True, nullable=False)
    full_name = Column(String(150), nullable=False)
    date_of_birth = Column(Date, nullable=False)
    club_id = Column(Integer, ForeignKey("clubs.id"), nullable=False)
    position = Column(String(30), nullable=False)
    category = Column(String(15), nullable=False)
    indigene_lga = Column(String(80), default="Aliero", nullable=False)
    phone_number = Column(String(25), default="", nullable=False)
    years_of_experience = Column(Integer, default=0)
    preferred_foot = Column(String(10), default="Right")
    photo_path = Column(String(255), nullable=True)
    registration_date = Column(Date, default=date.today, nullable=False)
    expiry_date = Column(Date, nullable=False)
    status = Column(String(20), default="ACTIVE", nullable=False)
    club = relationship("Club", back_populates="players")
    history_records = relationship("PlayerHistory", back_populates="player")

class PlayerHistory(Base):
    __tablename__ = "player_history"
    id = Column(Integer, primary_key=True, index=True)
    player_id = Column(Integer, ForeignKey("players.id"), nullable=False)
    club_name = Column(String(120), nullable=False)
    position = Column(String(30), nullable=True)
    season_or_period = Column(String(60), nullable=False)
    notes = Column(Text, nullable=True)
    recorded_at = Column(DateTime, default=datetime.utcnow)
    player = relationship("Player", back_populates="history_records")

class Competition(Base):
    __tablename__ = "competitions"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    season = Column(String(40), default="2026")
    format_type = Column(String(40), default="League")
    category = Column(String(20), default="Senior")
    status = Column(String(20), default="ONGOING")
    champion = Column(String(120), default="")
    description = Column(Text, default="")

class Match(Base):
    __tablename__ = "matches"
    id = Column(Integer, primary_key=True, index=True)
    competition_id = Column(Integer, ForeignKey("competitions.id"), nullable=False)
    stage = Column(String(40), default="League Match")
    group_name = Column(String(20), default="")
    home_club_id = Column(Integer, ForeignKey("clubs.id"), nullable=False)
    away_club_id = Column(Integer, ForeignKey("clubs.id"), nullable=False)
    match_date = Column(String(20), nullable=False)
    kickoff_time = Column(String(15), default="16:00")
    venue = Column(String(100), default="Main Stadium")
    status = Column(String(20), default="SCHEDULED")
    home_score = Column(Integer, default=0)
    away_score = Column(Integer, default=0)
    goalscorers = Column(Text, default="")
    match_report = Column(Text, default="")
    competition = relationship("Competition")
    home_club = relationship("Club", foreign_keys=[home_club_id])
    away_club = relationship("Club", foreign_keys=[away_club_id])

class NewsPost(Base):
    __tablename__ = "news_posts"
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(180), nullable=False)
    category = Column(String(50), default="Competition Update")
    summary = Column(Text, nullable=False)
    author = Column(String(80), default="WorldclassQwallo Editorial")
    published_at = Column(DateTime, default=datetime.utcnow)

class ArchiveRecord(Base):
    __tablename__ = "archive_records"
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(180), nullable=False)
    year_or_era = Column(String(40), nullable=False)
    category = Column(String(50), default="Tournament Winner")
    verification_status = Column(String(20), default="Unverified")
    details = Column(Text, nullable=False)

class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(Integer, primary_key=True, index=True)
    actor = Column(String(60), nullable=False)
    action = Column(String(80), nullable=False)
    target = Column(String(120), nullable=False)
    details = Column(Text, nullable=True)
    timestamp = Column(DateTime, default=datetime.utcnow)

Base.metadata.create_all(bind=engine)

def run_safe_migrations():
    insp = inspect(engine)
    with engine.begin() as conn:
        if "players" in insp.get_table_names():
            cols = [c["name"] for c in insp.get_columns("players")]
            if "indigene_lga" not in cols:
                conn.execute(text("ALTER TABLE players ADD COLUMN indigene_lga VARCHAR(80) DEFAULT 'Aliero' NOT NULL"))
            if "contract_expiration" not in cols:
                conn.execute(text("ALTER TABLE players ADD COLUMN contract_expiration VARCHAR(40) DEFAULT ''"))
        if "clubs" in insp.get_table_names():
            ccols = [c["name"] for c in insp.get_columns("clubs")]
            if "founded_year" not in ccols:
                conn.execute(text("ALTER TABLE clubs ADD COLUMN founded_year VARCHAR(20) DEFAULT 'Unverified'"))
            if "history" not in ccols:
                conn.execute(text("ALTER TABLE clubs ADD COLUMN history TEXT DEFAULT ''"))
            if "achievements" not in ccols:
                conn.execute(text("ALTER TABLE clubs ADD COLUMN achievements TEXT DEFAULT ''"))
            if "logo_path" not in ccols:
                conn.execute(text("ALTER TABLE clubs ADD COLUMN logo_path VARCHAR(255)"))

run_safe_migrations()

os.makedirs("uploads/players", exist_ok=True)
os.makedirs("uploads/clubs", exist_ok=True)
os.makedirs("uploads/coaches", exist_ok=True)
os.makedirs("static", exist_ok=True)

SECRET_KEY = os.getenv("AFA_SECRET_KEY", "alierofootball-worldclassqwallo-2026-secret")
REG_PREFIX = os.getenv("AFA_REG_PREFIX", "AFA")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

def calc_age(dob: date) -> int:
    t = date.today()
    return t.year - dob.year - ((t.month, t.day) < (dob.month, dob.day))

def add_three_years(issue_date: date) -> date:
    try:
        return issue_date.replace(year=issue_date.year + 3)
    except ValueError:
        return issue_date.replace(year=issue_date.year + 3, day=28)

def normalize_category(cat: str) -> str:
    c = (cat or "").strip().upper().replace("-", "")
    return "U17" if c == "U17" else "Senior"

def format_media_url(path_val: Optional[str]) -> Optional[str]:
    if not path_val:
        return None
    if path_val.startswith("http"):
        return path_val
    return f"/{path_val.lstrip('/')}"

async def upload_image_asset(upload_file: Optional[UploadFile], folder: str, public_id: str, local_dir: str) -> Optional[str]:
    if not upload_file or not upload_file.filename:
        return None
    ext = os.path.splitext(upload_file.filename)[1].lower() or ".jpg"
    if ext not in [".jpg", ".jpeg", ".png", ".webp"]:
        ext = ".jpg"    
    raw_bytes = await upload_file.read()
    if not raw_bytes:
        return None
    c_url = (os.getenv("CLOUDINARY_URL") or "").replace("\n", "").replace("\r", "").strip()
    if c_url.startswith("CLOUDINARY_URL="):
        c_url = c_url.split("=", 1)[1].strip()
    if c_url.startswith("cloudinary://") and cloudinary is not None:
        try:
            creds, cloud_name = c_url[len("cloudinary://"):].rsplit("@", 1)
            api_key, api_secret = creds.split(":", 1)
            cloudinary.config(
                cloud_name=cloud_name.strip(),
                api_key=api_key.strip(),
                api_secret=api_secret.strip(),
                secure=True,
            )
            res = cloudinary.uploader.upload(raw_bytes, folder=folder, public_id=public_id, overwrite=True)
            if res and res.get("secure_url"):
                return res.get("secure_url")
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Cloudinary error: {type(e).__name__}: {str(e)}")
    # Render's local filesystem is ephemeral unless a persistent disk is attached.
    # This fallback keeps development and first-time setup functional.
    os.makedirs(local_dir, exist_ok=True)
    safe_name = f"{public_id}{ext}"
    target = os.path.join(local_dir, safe_name)
    with open(target, "wb") as out:
        out.write(raw_bytes)
    return "/" + target.replace(os.sep, "/")

def seed_initial_data():
    default_pw = os.getenv("SUPERADMIN_PASSWORD", "AFA2026Launch!")
    with SessionLocal() as db:
        admin = db.query(User).filter(User.username == "superadmin").first()
        if not admin:
            db.add(User(
                username="superadmin",
                full_name="Founder - WorldclassQwallo",
                password_hash=hash_password(default_pw),
                role="Super Administrator",
            ))
        elif not admin.password_hash.startswith("pbkdf2$"):
            admin.password_hash = hash_password(default_pw)
        db.commit()

        if db.query(Competition).count() == 0:
            comps = [
                ("Premier League", "2026", "League", "Senior", "ONGOING", "Flagship annual league competition."),
                ("Champions League", "2026", "Group + Knockout", "Senior", "UPCOMING", "Elite tournament featuring group stages and knockout rounds."),
                ("Ramadan Cup", "2026", "Group + Knockout", "Senior", "UPCOMING", "Annual Ramadan grassroots tournament."),
                ("Maraqi Competition (Babbar Sallah)", "2026", "Knockout", "Senior", "UPCOMING", "Traditional Babbar Sallah festival football competition."),
            ]
            for name, season, fmt, cat, st, desc in comps:
                db.add(Competition(name=name, season=season, format_type=fmt, category=cat, status=st, description=desc))
            db.commit()

seed_initial_data()

app = FastAPI(title="WorldclassQwallo — Kebbi State Football Platform")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
app.mount("/static", StaticFiles(directory="static"), name="static")
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=["HS256"])
        user = db.query(User).filter(User.username == payload.get("sub"), User.is_active == 1).first()
        if not user:
            raise HTTPException(status_code=401, detail="Invalid session")
        return user
    except Exception:
        raise HTTPException(status_code=401, detail="Please sign in again")

def get_user_from_token_str(token: str, db: Session) -> User:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=["HS256"])
        user = db.query(User).filter(User.username == payload.get("sub"), User.is_active == 1).first()
        if not user:
            raise HTTPException(status_code=401, detail="Invalid session")
        return user
    except Exception:
        raise HTTPException(status_code=401, detail="Unauthorized access")

def require_roles(user: User, allowed_roles: list[str]):
    if user.role not in allowed_roles and user.role != "Super Administrator":
        raise HTTPException(status_code=403, detail=f"Role '{user.role}' is not permitted for this action.")

def log_audit(db: Session, actor: str, action: str, target: str, details: str = ""):
    db.add(AuditLog(actor=actor, action=action, target=target, details=details))
    db.commit()
    
SUPPORTED_FORMATIONS = {
    "4-4-2": {"GK": 1, "DEF": 4, "MID": 4, "FWD": 2},
    "4-3-3": {"GK": 1, "DEF": 4, "MID": 3, "FWD": 3},
    "4-2-3-1": {"GK": 1, "DEF": 4, "MID": 5, "FWD": 1},
    "3-5-2": {"GK": 1, "DEF": 3, "MID": 5, "FWD": 2},
}

def ensure_lineups_table(db: Session):
    db.execute(text("""
        CREATE TABLE IF NOT EXISTS wq_match_lineups (
            id SERIAL PRIMARY KEY,
            match_id INTEGER NOT NULL,
            club_id INTEGER NOT NULL,
            formation VARCHAR(16) NOT NULL DEFAULT '4-4-2',
            entries_json TEXT NOT NULL DEFAULT '[]',
            subs_log_json TEXT NOT NULL DEFAULT '[]',
            is_published BOOLEAN NOT NULL DEFAULT FALSE,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (match_id, club_id)
        )
    """))
    db.commit()

@app.get("/api/public/matches/{match_id}/lineups")
def get_match_lineups(match_id: int, include_draft: bool = False, db: Session = Depends(get_db)):
    import json
    ensure_lineups_table(db)
    mrow = db.execute(
        text("SELECT id, home_club_id, away_club_id, status FROM wq_matches WHERE id = :m"),
        {"m": match_id},
    ).fetchone()
    if not mrow:
        raise HTTPException(status_code=404, detail="Match not found.")
    _, home_id, away_id, status = mrow

    def build_side(club_id: int):
        club = db.query(Club).filter(Club.id == club_id).first()
        lrow = db.execute(
            text("""
                SELECT formation, entries_json, subs_log_json, is_published
                FROM wq_match_lineups
                WHERE match_id = :m AND club_id = :c
            """),
            {"m": match_id, "c": club_id},
        ).fetchone()
        published = bool(lrow[3]) if lrow else False
        entries = json.loads(lrow[1]) if (lrow and (published or include_draft)) else []
        subs_log = json.loads(lrow[2]) if (lrow and (published or include_draft)) else []
        player_map = {
            p.id: {"id": p.id, "full_name": p.full_name, "reg_number": p.registration_number, "position": p.position}
            for p in db.query(Player).filter(Player.club_id == club_id).all()
        }
        enriched = []
        for item in entries:
            pid = int(item.get("player_id") or 0)
            if pid not in player_map:
                continue
            enriched.append({
                "player_id": pid,
                "full_name": player_map[pid]["full_name"],
                "jersey_number": str(item.get("jersey_number") or "").strip(),
                "line": str(item.get("line") or "MID").upper(),
                "role": str(item.get("role") or "STARTER").upper(),
                "slot": int(item.get("slot") or 0),
            })
        enriched.sort(key=lambda x: x["slot"])
        return {
            "club_id": club_id,
            "club_name": club.name if club else "Unknown Club",
            "club_code": club.code if club else "CLB",
            "logo": format_media_url(club.logo_path) if (club and club.logo_path) else None,
            "formation": lrow[0] if lrow else "4-4-2",
            "is_published": published,
            "starters": [x for x in enriched if x["role"] == "STARTER"],
            "substitutes": [x for x in enriched if x["role"] == "SUB"],
            "substitutions": subs_log,
            "squad": list(player_map.values()),
        }

    return {
        "match_id": match_id,
        "status": status,
        "formations": list(SUPPORTED_FORMATIONS.keys()),
        "home": build_side(home_id),
        "away": build_side(away_id),
    }

@app.post("/api/admin/matches/{match_id}/lineups")
async def save_match_lineup(
    match_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    import json
    require_roles(user, ["Super Administrator", "Registration Administrator", "News/Media Administrator"])
    ensure_lineups_table(db)
    data = await request.json()
    club_id = int(data.get("club_id") or 0)
    formation = str(data.get("formation") or "4-4-2").strip()
    if formation not in SUPPORTED_FORMATIONS:
        raise HTTPException(status_code=400, detail="Unsupported formation.")
    mrow = db.execute(
        text("SELECT home_club_id, away_club_id FROM wq_matches WHERE id = :m"),
        {"m": match_id},
    ).fetchone()
    if not mrow or club_id not in (mrow[0], mrow[1]):
        raise HTTPException(status_code=400, detail="Club is not part of this match.")
    valid_ids = {p.id for p in db.query(Player).filter(Player.club_id == club_id).all()}
    entries = data.get("entries") or []
    seen = set()
    clean_entries = []
    for idx, e in enumerate(entries):
        pid = int(e.get("player_id") or 0)
        if pid not in valid_ids or pid in seen:
            raise HTTPException(status_code=400, detail="Each selected player must be unique and belong to this club.")
        seen.add(pid)
        line = str(e.get("line") or "MID").upper()
        if line not in ("GK", "DEF", "MID", "FWD"):
            line = "MID"
        role = "STARTER" if str(e.get("role") or "STARTER").upper() == "STARTER" else "SUB"
        clean_entries.append({
            "player_id": pid,
            "jersey_number": str(e.get("jersey_number") or "").strip()[:4],
            "line": line,
            "role": role,
            "slot": int(e.get("slot") or idx),
        })
    starters = [x for x in clean_entries if x["role"] == "STARTER"]
    if len(starters) > 11:
        raise HTTPException(status_code=400, detail="A starting line-up cannot exceed 11 players.")
    is_published = bool(data.get("is_published", True))
    subs_log = data.get("substitutions") or []
    db.execute(
        text("""
            INSERT INTO wq_match_lineups (match_id, club_id, formation, entries_json, subs_log_json, is_published, updated_at)
            VALUES (:m, :c, :f, :e, :s, :p, CURRENT_TIMESTAMP)
            ON CONFLICT (match_id, club_id)
            DO UPDATE SET formation = EXCLUDED.formation,
                          entries_json = EXCLUDED.entries_json,
                          subs_log_json = EXCLUDED.subs_log_json,
                          is_published = EXCLUDED.is_published,
                          updated_at = CURRENT_TIMESTAMP
        """),
        {
            "m": match_id,
            "c": club_id,
            "f": formation,
            "e": json.dumps(clean_entries),
            "s": json.dumps(subs_log),
            "p": is_published,
        },
    )
    db.commit()
    return {"saved": True, "is_published": is_published}

@app.post("/api/admin/matches/{match_id}/substitutions")
async def record_live_substitution(
    match_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    import json
    require_roles(user, ["Super Administrator", "Registration Administrator", "News/Media Administrator"])
    ensure_lineups_table(db)
    data = await request.json()
    club_id = int(data.get("club_id") or 0)
    out_id = int(data.get("player_out_id") or 0)
    in_id = int(data.get("player_in_id") or 0)
    minute = str(data.get("minute") or "").strip()[:8]
    lrow = db.execute(
        text("SELECT entries_json, subs_log_json FROM wq_match_lineups WHERE match_id = :m AND club_id = :c"),
        {"m": match_id, "c": club_id},
    ).fetchone()
    if not lrow:
        raise HTTPException(status_code=404, detail="Publish a line-up for this club first.")
    entries = json.loads(lrow[0] or "[]")
    subs_log = json.loads(lrow[1] or "[]")
    out_entry = next((x for x in entries if x["player_id"] == out_id and x["role"] == "STARTER"), None)
    in_entry = next((x for x in entries if x["player_id"] == in_id and x["role"] == "SUB"), None)
    if not out_entry or not in_entry:
        raise HTTPException(status_code=400, detail="Select one active starter going off and one substitute coming on.")
    out_entry["role"] = "SUB"
    in_entry["role"] = "STARTER"
    in_entry["line"] = out_entry["line"]
    in_entry["slot"] = out_entry["slot"]
    p_out = db.query(Player).filter(Player.id == out_id).first()
    p_in = db.query(Player).filter(Player.id == in_id).first()
    subs_log.append({
        "minute": minute,
        "out_name": p_out.full_name if p_out else str(out_id),
        "in_name": p_in.full_name if p_in else str(in_id),
    })
    db.execute(
        text("UPDATE wq_match_lineups SET entries_json = :e, subs_log_json = :s, updated_at = CURRENT_TIMESTAMP WHERE match_id = :m AND club_id = :c"),
        {"e": json.dumps(entries), "s": json.dumps(subs_log), "m": match_id, "c": club_id},
    )
    db.commit()
    return {"updated": True, "substitutions": subs_log}

@app.get("/health", include_in_schema=False)
def health_check(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok"}

@app.get("/robots.txt", include_in_schema=False)
def robots_txt():
    return Response(content=f"User-agent: *\nAllow: /\nSitemap: {PUBLIC_SITE_URL}/sitemap.xml\n", media_type="text/plain")

@app.get("/sitemap.xml", include_in_schema=False)
def sitemap_xml():
    xml = f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>{PUBLIC_SITE_URL}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url></urlset>'
    return Response(content=xml, media_type="application/xml")

@app.post("/api/auth/login")
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    uname = form_data.username.strip()
    if uname.lower() in ["superadmin", "worldclassqwallo"]:
        uname = "superadmin"
    user = db.query(User).filter(User.username == uname, User.is_active == 1).first()
    if not user or not verify_password(form_data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    token = jwt.encode({"sub": user.username, "role": user.role}, SECRET_KEY, algorithm="HS256")
    log_audit(db, user.username, "ADMIN_LOGIN", user.role, "Signed into control panel")
    return {"access_token": token, "token_type": "bearer", "username": user.username, "full_name": user.full_name, "role": user.role}

@app.get("/api/public/summary")
def public_summary(db: Session = Depends(get_db)):
    return {
        "total_players": db.query(Player).count(),
        "total_clubs": db.query(Club).count(),
        "total_competitions": db.query(Competition).count(),
        "live_matches": db.query(Match).filter(Match.status == "LIVE").count(),
    }

@app.get("/api/public/clubs")
def public_clubs(db: Session = Depends(get_db)):
    clubs = db.query(Club).order_by(Club.name.asc()).all()
    out = []
    for c in clubs:
        u17 = sum(1 for p in c.players if normalize_category(p.category) == "U17")
        sen = sum(1 for p in c.players if normalize_category(p.category) == "Senior")
        out.append({
            "id": c.id,
            "name": c.name,
            "code": c.code,
            "scope": c.category_scope,
            "location": c.location,
            "founded_year": c.founded_year or "Unverified",
            "history": c.history or "",
            "achievements": c.achievements or "",
            "logo_url": format_media_url(c.logo_path),
            "u17_count": u17,
            "senior_count": sen,
        })
    return out

@app.post("/api/admin/clubs")
async def admin_create_club(
    name: str = Form(...),
    code: str = Form(...),
    category_scope: str = Form("Both"),
    founded_year: str = Form("Unverified"),
    history: str = Form(""),
    achievements: str = Form(""),
    logo: Optional[UploadFile] = File(None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_roles(user, ["Super Administrator", "Registration Administrator"])
    clean_name = name.strip()
    clean_code = code.strip().upper()[:5]
    if not clean_name or len(clean_code) < 2:
        raise HTTPException(status_code=400, detail="Club name and 2-5 letter club code are required.")
    if db.query(Club).filter((Club.name == clean_name) | (Club.code == clean_code)).first():
        raise HTTPException(status_code=400, detail="A club with this name or code already exists.")

    saved_logo = await upload_image_asset(logo, "worldclassqwallo/clubs", clean_code, "uploads/clubs")
    club = Club(
        name=clean_name,
        code=clean_code,
        category_scope=category_scope,
        location="Kebbi State",
        founded_year=(founded_year or "Unverified").strip(),
        history=(history or "").strip(),
        achievements=(achievements or "").strip(),
        logo_path=saved_logo,
    )
    db.add(club)
    db.commit()
    db.refresh(club)
    log_audit(db, user.username, "REGISTER_CLUB", clean_code, f"Added club {clean_name} ({category_scope})")
    return {"id": club.id, "name": club.name, "code": club.code}

@app.get("/api/public/players")
def public_players(q: Optional[str] = Query(None), club_id: Optional[int] = Query(None), category: Optional[str] = Query(None), db: Session = Depends(get_db)):
    query = db.query(Player)
    if club_id:
        query = query.filter(Player.club_id == club_id)
    if category:
        norm = normalize_category(category)
        query = query.filter(Player.category.in_(["U17", "U-17"])) if norm == "U17" else query.filter(Player.category == "Senior")
    players = query.order_by(Player.id.desc()).all()

    result = []
    for p in players:
        if q:
            ql = q.lower()
            if ql not in p.full_name.lower() and ql not in p.registration_number.lower():
                continue
        eff_status = "EXPIRED" if p.expiry_date < date.today() else p.status
        result.append({
            "id": p.id,
            "reg_number": p.registration_number,
            "full_name": p.full_name,
            "club_name": p.club.name if p.club else "-",
            "position": p.position,
            "category": normalize_category(p.category),
            "age": calc_age(p.date_of_birth),
            "indigene_lga": p.indigene_lga,
            "expiry_date": p.expiry_date.strftime("%d %b %Y"),
            "status": "ACTIVE" if eff_status in ["ACTIVE", "VALID"] else eff_status,
        })
    return result

@app.get("/api/public/verify/{reg_number}")
def verify_player_id(reg_number: str, db: Session = Depends(get_db)):
    p = db.query(Player).filter(Player.registration_number == reg_number.strip().upper()).first()
    if not p:
        raise HTTPException(status_code=404, detail="Player not found")
    eff_status = "EXPIRED" if p.expiry_date < date.today() else p.status
    public_status = "ACTIVE" if eff_status in ["ACTIVE", "VALID"] else eff_status
    return {
        "reg_number": p.registration_number,
        "full_name": p.full_name,
        "photo_url": format_media_url(p.photo_path),
        "category": normalize_category(p.category),
        "club_name": p.club.name if p.club else "Unassigned",
        "position": p.position,
        "indigene_lga": p.indigene_lga,
        "status": public_status,
        "expiry_date": p.expiry_date.strftime("%d %b %Y"),
        "issuing_authority": "Aliero Football Association (AFA)",
    }

@app.get("/api/admin/players")
def admin_list_players(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    players = db.query(Player).order_by(Player.id.desc()).all()
    return [
        {
            "id": p.id,
            "reg_number": p.registration_number,
            "full_name": p.full_name,
            "date_of_birth": p.date_of_birth.isoformat(),
            "age": calc_age(p.date_of_birth),
            "club_id": p.club_id,
            "club_name": p.club.name if p.club else "-",
            "position": p.position,
            "category": normalize_category(p.category),
            "indigene_lga": p.indigene_lga,
            "registration_date": p.registration_date.isoformat(),
            "expiry_date": p.expiry_date.strftime("%d %b %Y"),
            "status": "ACTIVE" if p.status in ["ACTIVE", "VALID"] else p.status,
        }
        for p in players
    ]
    
@app.post("/api/admin/players")
async def admin_register_player(
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        require_roles(user, ["Super Administrator", "Registration Administrator"])
        form = await request.form()
        full_name = str(form.get("full_name") or "").strip()
        club_id_raw = str(form.get("club_id") or "").strip()
        position = str(form.get("position") or "Midfielder").strip()
        category = str(form.get("category") or "Senior").strip()
        dob_clean = str(
            form.get("date_of_birth")
            or form.get("dob")
            or form.get("birth_date")
            or form.get("birthdate")
            or ""
        ).strip()
        if not dob_clean:
            raise HTTPException(status_code=400, detail=f"Date of birth missing. Received fields: {list(form.keys())}")
        if "/" in dob_clean:
            from datetime import datetime
            dob = datetime.strptime(dob_clean, "%m/%d/%Y").date()
            dob_clean = dob.isoformat()
        else:
            dob = date.fromisoformat(dob_clean)
        indigene_lga = str(form.get("indigene_lga") or "Aliero").strip()
        photo = form.get("photo")

        if not full_name:
            raise HTTPException(status_code=400, detail="Full name is required")
        if not club_id_raw.isdigit():
            raise HTTPException(status_code=400, detail="Please select a valid club")
        club = db.query(Club).filter(Club.id == int(club_id_raw)).first()
        if not club:
            raise HTTPException(status_code=404, detail="Selected club not found")
        today = date.today()
        age = today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
        cat = normalize_category(category)
        if cat == "U17" and age >= 17:
            raise HTTPException(status_code=400, detail=f"U17 player must be under 17 (age: {age})")
        if age < 10 or age > 55:
            raise HTTPException(status_code=400, detail=f"Player age must be between 10 and 55 (age: {age})")

        count = db.query(Player).count() + 1
        reg_number = f"AFA-{club.code}-{today.year}-{count:04d}"
        while db.query(Player).filter(Player.registration_number == reg_number).first():
            count += 1
            reg_number = f"AFA-{club.code}-{today.year}-{count:04d}"

        saved_photo = None
        if photo is not None and getattr(photo, "filename", None):
            saved_photo = await upload_image_asset(
                photo,
                "worldclassqwallo/players",
                reg_number,
                "uploads/players",
            )

        player = Player(
            registration_number=reg_number,
            full_name=full_name,
            club_id=club.id,
            position=position,
            category=cat,
            date_of_birth=dob,
            indigene_lga=indigene_lga,
            registration_date=today,
            expiry_date=date(today.year + 3, today.month, min(today.day, 28)),
            status="ACTIVE",
            photo_path=saved_photo,
        )

        db.add(player)
        db.commit()
        db.refresh(player)

        try:
            db.add(PlayerHistory(
                player_id=player.id,
                club_name=club.name,
                position=player.position,
                season_or_period=f"Registered {today.strftime('%b %Y')}",
                notes="Initial registration",
            ))
            db.commit()
        except Exception:
            db.rollback()

        try:
            log_audit(db, user.username, "REGISTER_PLAYER", reg_number, f"Registered {player.full_name}")
        except Exception:
            db.rollback()

        return {"id": player.id, "reg_number": reg_number, "full_name": player.full_name}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"{type(e).__name__}: {str(e)}")

@app.get("/api/admin/players/{player_id}/card")
def download_afa_player_card(player_id: int, token: str = Query(...), db: Session = Depends(get_db)):
    user = get_user_from_token_str(token, db)
    require_roles(user, ["Super Administrator", "Registration Administrator"])
    p = db.query(Player).filter(Player.id == player_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Player not found")

    card_data = [{
        "registration_number": p.registration_number,
        "full_name": p.full_name,
        "age": calc_age(p.date_of_birth),
        "expiry_date": p.expiry_date.strftime("%d %b %Y"),
        "category": normalize_category(p.category),
        "club_name": p.club.name if p.club else "Unassigned",
        "indigene_lga": p.indigene_lga or "Aliero",
        "position": p.position,
        "photo_path": p.photo_path or "",
    }]
    pdf_buf = build_afa_id_pdf(card_data)
    log_audit(db, user.username, "GENERATE_ID_CARD", p.registration_number, "Downloaded official AFA ID PDF")
    return StreamingResponse(pdf_buf, media_type="application/pdf", headers={"Content-Disposition": f'inline; filename="AFA_ID_{p.registration_number}.pdf"'})

@app.get("/api/public/competitions")
def public_competitions(db: Session = Depends(get_db)):
    return [
        {"id": c.id, "name": c.name, "season": c.season, "format_type": c.format_type,
         "category": c.category, "status": c.status, "champion": c.champion, "description": c.description}
        for c in db.query(Competition).order_by(Competition.id.desc()).all()
    ]

@app.post("/api/admin/competitions")
def admin_create_competition(
    name: str = Form(...), season: str = Form("2026"), format_type: str = Form("League"),
    category: str = Form("Senior"), status: str = Form("UPCOMING"), champion: str = Form(""),
    description: str = Form(""), user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    require_roles(user, ["Super Administrator", "Competition Administrator"])
    name = name.strip()
    if not name or len(name) > 120:
        raise HTTPException(status_code=400, detail="Competition name is required (maximum 120 characters).")
    if db.query(Competition).filter(Competition.name.ilike(name)).first():
        raise HTTPException(status_code=409, detail="A competition with this name already exists.")
    if format_type not in {"League", "Group", "Knockout", "Group + Knockout"}:
        raise HTTPException(status_code=400, detail="Choose League, Group, Knockout or Group + Knockout format.")
    comp = Competition(name=name, season=season.strip()[:40], format_type=format_type,
                       category=category.strip()[:20], status=status.strip().upper()[:20],
                       champion=champion.strip()[:120], description=description.strip())
    db.add(comp); db.commit(); db.refresh(comp)
    log_audit(db, user.username, "CREATE_COMPETITION", f"Competition #{comp.id}", comp.name)
    return {"id": comp.id, "name": comp.name}

@app.put("/api/admin/competitions/{competition_id}")
def admin_update_competition(
    competition_id: int, name: str = Form(...), season: str = Form("2026"), format_type: str = Form("League"),
    category: str = Form("Senior"), status: str = Form("UPCOMING"), champion: str = Form(""),
    description: str = Form(""), user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    require_roles(user, ["Super Administrator", "Competition Administrator"])
    comp = db.query(Competition).filter(Competition.id == competition_id).first()
    if not comp:
        raise HTTPException(status_code=404, detail="Competition not found.")
    name = name.strip()
    if not name or len(name) > 120:
        raise HTTPException(status_code=400, detail="Competition name is required (maximum 120 characters).")
    duplicate = db.query(Competition).filter(Competition.name.ilike(name), Competition.id != competition_id).first()
    if duplicate:
        raise HTTPException(status_code=409, detail="Another competition already uses this name.")
    if format_type not in {"League", "Group", "Knockout", "Group + Knockout"}:
        raise HTTPException(status_code=400, detail="Invalid competition format.")
    comp.name=name; comp.season=season.strip()[:40]; comp.format_type=format_type
    comp.category=category.strip()[:20]; comp.status=status.strip().upper()[:20]
    comp.champion=champion.strip()[:120]; comp.description=description.strip()
    db.commit()
    log_audit(db, user.username, "UPDATE_COMPETITION", f"Competition #{comp.id}", comp.name)
    return {"id": comp.id, "name": comp.name}

@app.delete("/api/admin/competitions/{competition_id}")
def admin_delete_competition(competition_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_roles(user, ["Super Administrator", "Competition Administrator"])
    comp = db.query(Competition).filter(Competition.id == competition_id).first()
    if not comp:
        raise HTTPException(status_code=404, detail="Competition not found.")
    match_count = db.query(Match).filter(Match.competition_id == competition_id).count()
    if match_count:
        raise HTTPException(status_code=409, detail=f"This competition has {match_count} match(es). Delete or move those matches first. No records were changed.")
    name = comp.name
    db.delete(comp); db.commit()
    log_audit(db, user.username, "DELETE_COMPETITION", f"Competition #{competition_id}", name)
    return {"deleted": True, "id": competition_id}

@app.get("/api/public/matches")
def public_matches(competition_id: Optional[int] = Query(None), status: Optional[str] = Query(None), group_name: Optional[str] = Query(None), db: Session = Depends(get_db)):
    query = db.query(Match)
    if competition_id:
        query = query.filter(Match.competition_id == competition_id)
    if status:
        query = query.filter(Match.status == status.strip().upper())
    if group_name:
        query = query.filter(Match.group_name == group_name.strip())
    return [
        {"id": m.id, "competition_id": m.competition_id, "competition_name": m.competition.name if m.competition else "-",
         "stage": m.stage, "group_name": m.group_name or "", "home_club_id": m.home_club_id,
         "home_club": m.home_club.name if m.home_club else "-", "away_club_id": m.away_club_id,
         "away_club": m.away_club.name if m.away_club else "-", "match_date": m.match_date,
         "kickoff_time": m.kickoff_time, "venue": m.venue, "status": m.status,
         "home_score": m.home_score, "away_score": m.away_score,
         "goalscorers": m.goalscorers, "match_report": m.match_report}
        for m in query.order_by(Match.match_date.asc(), Match.kickoff_time.asc(), Match.id.asc()).all()
    ]

@app.post("/api/admin/matches")
def admin_create_match(
    competition_id: int = Form(...), stage: str = Form("League Match"), group_name: str = Form(""),
    home_club_id: int = Form(...), away_club_id: int = Form(...), match_date: str = Form(...),
    kickoff_time: str = Form("16:00"), venue: str = Form("Main Stadium"), status: str = Form("SCHEDULED"),
    home_score: int = Form(0), away_score: int = Form(0), goalscorers: str = Form(""), match_report: str = Form(""),
    user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    require_roles(user, ["Super Administrator", "Competition Administrator"])
    comp = db.query(Competition).filter(Competition.id == competition_id).first()
    home = db.query(Club).filter(Club.id == home_club_id).first()
    away = db.query(Club).filter(Club.id == away_club_id).first()
    if not comp: raise HTTPException(status_code=400, detail="Choose a valid competition.")
    if not home or not away: raise HTTPException(status_code=400, detail="Choose two valid clubs.")
    if home_club_id == away_club_id: raise HTTPException(status_code=400, detail="Home and Away clubs must be different.")
    if home_score < 0 or away_score < 0: raise HTTPException(status_code=400, detail="Scores cannot be negative.")
    status = status.strip().upper()
    if status not in {"SCHEDULED", "LIVE", "COMPLETED", "POSTPONED", "CANCELLED"}:
        raise HTTPException(status_code=400, detail="Invalid match status.")
    m = Match(competition_id=competition_id, stage=stage.strip()[:40], group_name=group_name.strip()[:40],
              home_club_id=home_club_id, away_club_id=away_club_id, match_date=match_date.strip()[:20],
              kickoff_time=kickoff_time.strip()[:15], venue=venue.strip()[:100], status=status,
              home_score=home_score, away_score=away_score, goalscorers=goalscorers.strip(), match_report=match_report.strip())
    db.add(m); db.commit(); db.refresh(m)
    log_audit(db, user.username, "CREATE_MATCH", f"Match #{m.id}", f"{home.name} vs {away.name} — {comp.name}")
    return {"id": m.id, "status": m.status}

@app.put("/api/admin/matches/{match_id}")
def admin_update_match(
    match_id: int, status: str = Form(...), home_score: int = Form(0), away_score: int = Form(0),
    goalscorers: str = Form(""), match_report: str = Form(""), user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    require_roles(user, ["Super Administrator", "Competition Administrator"])
    m = db.query(Match).filter(Match.id == match_id).first()
    if not m: raise HTTPException(status_code=404, detail="Match not found.")
    status = status.strip().upper()
    if status not in {"SCHEDULED", "LIVE", "COMPLETED", "POSTPONED", "CANCELLED"}:
        raise HTTPException(status_code=400, detail="Invalid match status.")
    if home_score < 0 or away_score < 0: raise HTTPException(status_code=400, detail="Scores cannot be negative.")
    m.status=status; m.home_score=home_score; m.away_score=away_score
    m.goalscorers=goalscorers.strip(); m.match_report=match_report.strip()
    db.commit()
    log_audit(db, user.username, "UPDATE_MATCH", f"Match #{m.id}", f"{m.status}: {m.home_score}-{m.away_score}")
    return {"id": m.id, "status": m.status}

@app.delete("/api/admin/matches/{match_id}")
def admin_delete_match(match_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_roles(user, ["Super Administrator", "Competition Administrator"])
    m = db.query(Match).filter(Match.id == match_id).first()
    if not m: raise HTTPException(status_code=404, detail="Match not found.")
    label = f"{m.home_club.name if m.home_club else 'Home'} vs {m.away_club.name if m.away_club else 'Away'}"
    db.delete(m); db.commit()
    log_audit(db, user.username, "DELETE_MATCH", f"Match #{match_id}", label)
    return {"deleted": True, "id": match_id}

@app.get("/api/public/standings/{competition_id}")
def competition_standings(competition_id: int, group_name: Optional[str] = Query(None), db: Session = Depends(get_db)):
    query = db.query(Match).filter(Match.competition_id == competition_id, Match.status == "COMPLETED")
    query = query.filter(Match.stage.in_(["League Match", "Group Stage", "League", "Group"]))
    if group_name:
        query = query.filter(Match.group_name == group_name.strip())
    matches = query.all()
    table = {}
    def ensure(c):
        if c.id not in table:
            table[c.id] = {"club_id": c.id, "club_name": c.name, "code": c.code, "p": 0, "w": 0, "d": 0, "l": 0, "gf": 0, "ga": 0, "gd": 0, "pts": 0}
    for m in matches:
        if not m.home_club or not m.away_club: continue
        ensure(m.home_club); ensure(m.away_club)
        h, a = table[m.home_club.id], table[m.away_club.id]
        hs, aws = m.home_score or 0, m.away_score or 0
        h["p"] += 1; a["p"] += 1; h["gf"] += hs; h["ga"] += aws
        a["gf"] += aws; a["ga"] += hs
        if hs > aws: h["w"] += 1; h["pts"] += 3; a["l"] += 1
        elif hs < aws: a["w"] += 1; a["pts"] += 3; h["l"] += 1
        else: h["d"] += 1; a["d"] += 1; h["pts"] += 1; a["pts"] += 1
    rows = list(table.values())
    for r in rows: r["gd"] = r["gf"] - r["ga"]
    rows.sort(key=lambda x: (x["pts"], x["gd"], x["gf"]), reverse=True)
    return rows

@app.get("/api/public/news")
def public_news(db: Session = Depends(get_db)):
    return [{"id": n.id, "title": n.title, "category": n.category, "summary": n.summary, "author": n.author, "published_at": n.published_at.strftime("%d %b %Y") if n.published_at else ""} for n in db.query(NewsPost).order_by(NewsPost.id.desc()).all()]

@app.post("/api/admin/news")
def admin_create_news(title: str = Form(...), category: str = Form("Competition Update"), summary: str = Form(...), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_roles(user, ["Super Administrator", "News/Media Administrator"])
    post = NewsPost(title=title.strip(), category=category.strip(), summary=summary.strip(), author=user.full_name)
    db.add(post); db.commit()
    log_audit(db, user.username, "PUBLISH_NEWS", post.title[:60], post.category)
    return {"id": post.id, "title": post.title}

@app.get("/api/public/archives")
def public_archives(db: Session = Depends(get_db)):
    return [{"id": a.id, "title": a.title, "year_or_era": a.year_or_era, "category": a.category, "verification_status": a.verification_status, "details": a.details} for a in db.query(ArchiveRecord).order_by(ArchiveRecord.id.desc()).all()]

@app.post("/api/admin/archives")
def admin_create_archive(title: str = Form(...), year_or_era: str = Form(...), verification_status: str = Form("Unverified"), details: str = Form(...), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_roles(user, ["Super Administrator", "News/Media Administrator", "Competition Administrator"])
    rec = ArchiveRecord(title=title.strip(), year_or_era=year_or_era.strip(), verification_status=verification_status.strip(), details=details.strip())
    db.add(rec); db.commit()
    log_audit(db, user.username, "ADD_ARCHIVE", rec.title[:60], rec.verification_status)
    return {"id": rec.id, "title": rec.title}

@app.post("/api/admin/users")
def admin_create_user(username: str = Form(...), full_name: str = Form(...), password: str = Form(...), role: str = Form("Registration Administrator"), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_roles(user, ["Super Administrator"])
    uname = username.strip()
    if len(uname) < 3 or len(password) < 6:
        raise HTTPException(status_code=400, detail="Username must be at least 3 chars and password at least 6 chars.")
    if db.query(User).filter(User.username == uname).first():
        raise HTTPException(status_code=400, detail="Username already exists.")
    new_u = User(username=uname, full_name=full_name.strip(), password_hash=hash_password(password), role=role, is_active=1)
    db.add(new_u); db.commit()
    log_audit(db, user.username, "CREATE_ADMIN", uname, f"Assigned role: {role}")
    return {"id": new_u.id, "username": new_u.username, "role": new_u.role}

@app.post("/api/admin/change-password")
def admin_change_password(current_password: str = Form(...), new_password: str = Form(...), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    if len(new_password.strip()) < 6:
        raise HTTPException(status_code=400, detail="New password must be at least 6 characters.")
    user.password_hash = hash_password(new_password.strip())
    db.commit()
    log_audit(db, user.username, "CHANGE_PASSWORD", user.username, "Updated account password")
    return {"message": "Password updated successfully."}

@app.get("/api/admin/audit-logs")
def admin_audit_logs(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_roles(user, ["Super Administrator"])
    return [{"id": l.id, "actor": l.actor, "action": l.action, "target": l.target, "details": l.details or "", "timestamp": l.timestamp.strftime("%Y-%m-%d %H:%M UTC") if l.timestamp else ""} for l in db.query(AuditLog).order_by(AuditLog.id.desc()).limit(100).all()]

@app.get("/api/admin/backup/json")
def admin_export_backup(token: str = Query(...), db: Session = Depends(get_db)):
    user = get_user_from_token_str(token, db)
    require_roles(user, ["Super Administrator"])
    ensure_matchcenter_tables(db)
    ensure_news_table(db)
    ensure_applications_table(db)
    payload = {
        "exported_at": datetime.utcnow().isoformat() + "Z",
        "platform": "WorldclassQwallo",
        "clubs": [{"id": c.id, "name": c.name, "code": c.code, "category_scope": c.category_scope,
                   "location": c.location, "founded_year": c.founded_year, "history": c.history,
                   "achievements": c.achievements, "logo_url": c.logo_path, "is_suspended": c.is_suspended}
                  for c in db.query(Club).all()],
        "players": [{"id": p.id, "registration_number": p.registration_number, "full_name": p.full_name,
                     "date_of_birth": p.date_of_birth.isoformat(), "club_id": p.club_id, "position": p.position,
                     "category": p.category, "indigene_lga": p.indigene_lga, "phone_number": p.phone_number,
                     "years_of_experience": p.years_of_experience, "preferred_foot": p.preferred_foot,
                     "registration_date": p.registration_date.isoformat() if p.registration_date else None,
                     "expiry_date": p.expiry_date.isoformat(), "status": p.status, "photo_url": p.photo_path}
                    for p in db.query(Player).all()],
        "player_history": [{"id": h.id, "player_id": h.player_id, "club_name": h.club_name,
                            "position": h.position, "season_or_period": h.season_or_period,
                            "notes": h.notes, "recorded_at": h.recorded_at.isoformat() if h.recorded_at else None}
                           for h in db.query(PlayerHistory).all()],
        "competitions": [{"id": comp.id, "name": comp.name, "season": comp.season,
                          "format_type": comp.format_type, "category": comp.category,
                          "status": comp.status, "champion": comp.champion, "description": comp.description}
                         for comp in db.query(Competition).all()],
        "matches": [{"id": m.id, "competition_id": m.competition_id, "stage": m.stage,
                     "group_name": m.group_name, "home_club_id": m.home_club_id,
                     "away_club_id": m.away_club_id, "match_date": m.match_date,
                     "kickoff_time": m.kickoff_time, "venue": m.venue, "status": m.status,
                     "home_score": m.home_score, "away_score": m.away_score,
                     "goalscorers": m.goalscorers, "match_report": m.match_report}
                    for m in db.query(Match).all()],
        "user_accounts": [{"id": u.id, "username": u.username, "full_name": u.full_name,
                           "role": u.role, "club_id": u.club_id, "is_active": u.is_active}
                          for u in db.query(User).all()],
        "archive_records": [{"id": ar.id, "title": ar.title, "year_or_era": ar.year_or_era,
                             "category": ar.category, "verification_status": ar.verification_status,
                             "details": ar.details} for ar in db.query(ArchiveRecord).all()],
        "audit_logs": [{"id": log.id, "actor": log.actor, "action": log.action,
                        "target": log.target, "details": log.details,
                        "timestamp": log.timestamp.isoformat() if log.timestamp else None}
                       for log in db.query(AuditLog).all()],
        "matchcenter_competitions": [
            {"id": r[0], "name": r[1], "format": r[2], "town": r[3], "legacy_competition_id": r[4]}
            for r in db.execute(text("SELECT id, name, format, town, legacy_competition_id FROM wq_competitions ORDER BY id")).fetchall()
        ],
        "matchcenter_matches": [
            {"id": r[0], "competition_id": r[1], "group_name": r[2], "match_date": r[3],
             "kickoff_time": r[4], "home_club_id": r[5], "away_club_id": r[6],
             "home_score": r[7], "away_score": r[8], "home_scorers": r[9], "away_scorers": r[10],
             "home_assists": r[11], "away_assists": r[12], "status": r[13],
             "legacy_match_id": r[14], "legacy_match_report": r[15]}
            for r in db.execute(text("""
                SELECT id, competition_id, group_name, match_date, kickoff_time,
                       home_club_id, away_club_id, home_score, away_score,
                       home_scorers, away_scorers, home_assists, away_assists, status,
                       legacy_match_id, legacy_match_report
                FROM wq_matches ORDER BY id
            """)).fetchall()
        ],
        "automatic_player_stats": [
            {"match_id": r[0], "player_id": r[1], "goals": r[2], "assists": r[3]}
            for r in db.execute(text("SELECT match_id, player_id, goals, assists FROM wq_match_player_stats ORDER BY match_id, player_id")).fetchall()
        ],
        "news_posts": [
            {"id": n.id, "title": n.title, "category": n.category, "summary": n.summary,
             "author": n.author, "published_at": n.published_at.isoformat() if n.published_at else None}
            for n in db.query(NewsPost).order_by(NewsPost.id.asc()).all()
        ],
        "hub_news": [
            {"id": r[0], "title": r[1], "body": r[2], "created_at": str(r[3])}
            for r in db.execute(text("SELECT id, title, body, created_at FROM wq_news ORDER BY id")).fetchall()
        ],
        "registration_applications": [
            {"id": r[0], "app_type": r[1], "payload_json": r[2], "asset_url": r[3],
             "receipt_url": r[4], "status": r[5], "created_at": str(r[6])}
            for r in db.execute(text("""
                SELECT id, app_type, payload_json, asset_url, receipt_url, status, created_at
                FROM registration_applications ORDER BY id
            """)).fetchall()
        ],
    }
    if "match_player_stats" in inspect(db.bind).get_table_names():
        payload["legacy_manual_player_stats"] = [
            {"id": r[0], "player_id": r[1], "goals": r[2], "assists": r[3],
             "match_label": r[4], "created_at": str(r[5])}
            for r in db.execute(text("""
                SELECT id, player_id, goals, assists, match_label, created_at
                FROM match_player_stats ORDER BY id
            """)).fetchall()
        ]
    log_audit(db, user.username, "EXPORT_BACKUP", "FULL_JSON", f"Exported {len(payload['players'])} players")
    return JSONResponse(content=payload, headers={"Content-Disposition": f'attachment; filename="WorldclassQwallo_Backup_{date.today().isoformat()}.json"'})
    
@app.put("/api/admin/clubs/{club_id}")
async def admin_edit_club(
    club_id: int,
    name: str = Form(...),
    code: str = Form(...),
    category_scope: str = Form("Both"),
    founded_year: str = Form("Unverified"),
    history: str = Form(""),
    achievements: str = Form(""),
    logo: Optional[UploadFile] = File(None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_roles(user, ["Super Administrator", "Registration Administrator"])
    c = db.query(Club).filter(Club.id == club_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Club not found")
    c.name = name.strip()
    c.code = code.strip().upper()[:5]
    c.category_scope = category_scope
    c.founded_year = (founded_year or "Unverified").strip()
    c.history = (history or "").strip()
    c.achievements = (achievements or "").strip()
    if logo and logo.filename:
        c.logo_path = await upload_image_asset(logo, "worldclassqwallo/clubs", c.code, "uploads/clubs")
    db.commit()
    log_audit(db, user.username, "EDIT_CLUB", c.code, f"Updated club {c.name}")
    return {"id": c.id, "name": c.name}

@app.put("/api/admin/players/{player_id}")
async def admin_edit_player(
    player_id: int,
    full_name: str = Form(...),
    club_id: int = Form(...),
    position: str = Form(...),
    category: str = Form(...),
    indigene_lga: str = Form("Aliero"),
    status: str = Form("ACTIVE"),
    photo: Optional[UploadFile] = File(None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_roles(user, ["Super Administrator", "Registration Administrator"])
    p = db.query(Player).filter(Player.id == player_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Player not found")
    old_club = p.club.name if p.club else ""
    new_club = db.query(Club).filter(Club.id == club_id).first()
    if not new_club:
        raise HTTPException(status_code=404, detail="Selected club not found")
    p.full_name = full_name.strip()
    p.club_id = new_club.id
    p.position = position.strip()
    p.category = normalize_category(category)
    p.indigene_lga = (indigene_lga or "Aliero").strip()
    p.status = status.strip().upper()
    if photo and photo.filename:
        p.photo_path = await upload_image_asset(photo, "worldclassqwallo/players", p.registration_number, "uploads/players")
    if old_club != new_club.name:
        db.add(PlayerHistory(
            player_id=p.id,
            club_name=new_club.name,
            position=p.position,
            season_or_period=f"Updated {date.today().strftime('%b %Y')}",
            notes=f"Transferred/Updated from {old_club} to {new_club.name}",
        ))
    db.commit()
    log_audit(db, user.username, "EDIT_PLAYER", p.registration_number, f"Updated {p.full_name} ({p.status})")
    return {"id": p.id, "reg_number": p.registration_number}


@app.delete("/api/admin/clubs/{club_id}")
def admin_delete_club(club_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_roles(user, ["Super Administrator", "Registration Administrator"])
    club = db.query(Club).filter(Club.id == club_id).first()
    if not club:
        raise HTTPException(status_code=404, detail="Club not found")
    blockers = []
    if db.query(Player).filter(Player.club_id == club_id).count(): blockers.append("registered players")
    if db.query(Match).filter((Match.home_club_id == club_id) | (Match.away_club_id == club_id)).count(): blockers.append("match history")
    if db.query(User).filter(User.club_id == club_id).count(): blockers.append("administrator accounts")
    try:
        if inspect(engine).has_table("wq_matches"):
            count = db.execute(text("SELECT COUNT(*) FROM wq_matches WHERE home_club_id=:i OR away_club_id=:i"), {"i": club_id}).scalar()
            if count: blockers.append("Match Centre history")
    except Exception:
        pass
    if blockers:
        raise HTTPException(status_code=409, detail="Cannot delete this club because it is linked to " + ", ".join(blockers) + ". Transfer or resolve those records first.")
    name, code = club.name, club.code
    db.delete(club)
    db.commit()
    log_audit(db, user.username, "DELETE_CLUB", code, f"Deleted club {name}")
    return {"success": True, "message": f"{name} deleted successfully"}


@app.delete("/api/admin/players/{player_id}")
def admin_delete_player(player_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_roles(user, ["Super Administrator", "Registration Administrator"])
    player = db.query(Player).filter(Player.id == player_id).first()
    if not player:
        raise HTTPException(status_code=404, detail="Player not found")
    blockers = []
    if db.query(PlayerHistory).filter(PlayerHistory.player_id == player_id).count(): blockers.append("player history")
    try:
        if inspect(engine).has_table("wq_match_player_stats"):
            count = db.execute(text("SELECT COUNT(*) FROM wq_match_player_stats WHERE player_id=:i"), {"i": player_id}).scalar()
            if count: blockers.append("recorded match statistics")
    except Exception:
        pass
    if blockers:
        raise HTTPException(status_code=409, detail="Cannot delete this player because they have " + ", ".join(blockers) + ". Preserve the player's history or resolve those records first.")
    reg, name = player.registration_number, player.full_name
    db.delete(player)
    db.commit()
    log_audit(db, user.username, "DELETE_PLAYER", reg, f"Deleted player {name}")
    return {"success": True, "message": f"{name} deleted successfully"}


@app.get("/api/public/stats/leaders")
def get_stat_leaders(db: Session = Depends(get_db)):
    # Leaderboards are derived only from completed Match Centre results.
    ensure_matchcenter_tables(db)
    rows = db.execute(text("""
        SELECT p.registration_number, p.full_name, c.name AS club_name,
               COALESCE(SUM(s.goals), 0) AS goals,
               COALESCE(SUM(s.assists), 0) AS assists
        FROM wq_match_player_stats s
        JOIN players p ON p.id = s.player_id
        LEFT JOIN clubs c ON c.id = p.club_id
        GROUP BY p.id, p.registration_number, p.full_name, c.name
    """)).fetchall()
    items = [
        {"reg_number": r[0], "full_name": r[1], "club_name": r[2] or "",
         "goals": int(r[3]), "assists": int(r[4])}
        for r in rows
    ]
    top_scorers = sorted([x for x in items if x["goals"] > 0],
                         key=lambda x: (-x["goals"], -x["assists"], x["full_name"]))[:20]
    top_assists = sorted([x for x in items if x["assists"] > 0],
                         key=lambda x: (-x["assists"], -x["goals"], x["full_name"]))[:20]
    return {"top_scorers": top_scorers, "top_assists": top_assists}


@app.get("/print-id-card/{reg_number}", include_in_schema=False)
def print_player_id_card(reg_number: str, db: Session = Depends(get_db)):
    import io, base64, html as html_mod, qrcode
    from fastapi.responses import HTMLResponse
    clean_reg = reg_number.strip().upper()
    p = db.query(Player).filter(Player.registration_number == clean_reg).first()
    if not p:
        raise HTTPException(status_code=404, detail="Player not found")
    club_name = p.club.name if p.club else "Unattached"
    site = PUBLIC_SITE_URL
    qr = qrcode.QRCode(version=1, box_size=6, border=1)
    qr.add_data(f"{site}/?verify={clean_reg}")
    qr.make(fit=True)
    buf = io.BytesIO()
    qr.make_image(fill_color="#0B1F3A", back_color="white").convert("RGB").save(buf, format="PNG")
    qr_b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    photo_src = p.photo_path or "/static/wq_logo.png"
    if not photo_src.startswith("http") and not photo_src.startswith("/"):
        photo_src = "/" + photo_src
    db.commit()
    ce_row = db.execute(
        text("SELECT contract_expiration FROM players WHERE id = :pid"),
        {"pid": p.id},
    ).fetchone()
    contract_exp = (ce_row[0] if ce_row and ce_row[0] else "").strip() or "Unset"
    esc = html_mod.escape
    page = f"""<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ID Card - {esc(clean_reg)}</title>
<style>
body{{font-family:system-ui,sans-serif;background:#eef2f6;display:flex;flex-direction:column;align-items:center;padding:20px;margin:0}}
.idcard{{width:340px;background:linear-gradient(135deg,#07152B,#0B1F3A 65%,#12362B);color:#fff;border:3px solid #E5A93C;border-radius:14px;padding:14px;box-sizing:border-box}}
.hdr{{font-size:12px;font-weight:800;letter-spacing:.05em;color:#E5A93C;text-align:center;border-bottom:1px solid rgba(229,169,60,.4);padding-bottom:6px;margin-bottom:10px}}
.row{{display:flex;gap:10px;align-items:center}}
.photo{{width:78px;height:94px;object-fit:cover;border-radius:8px;border:2px solid #E5A93C;background:#fff}}
.meta{{flex:1;font-size:12px;line-height:1.45}}
.qr{{width:78px;height:78px;background:#fff;padding:3px;border-radius:6px}}
.btn{{margin-top:14px;background:#E5A93C;color:#0B1F3A;border:none;border-radius:8px;padding:10px 18px;font-weight:800;cursor:pointer}}
@media print{{body{{background:#fff;padding:0}}.btn{{display:none}}}}
</style></head><body>
<div class="idcard">
  <div class="hdr">WORLDCLASSQWALLO • OFFICIAL PLAYER ID</div>
  <div class="row">
    <img class="photo" src="{esc(photo_src)}" alt="Passport">
    <div class="meta">
      <div style="font-weight:800;font-size:14px">{esc(p.full_name)}</div>
      <div>ID: <b>{esc(clean_reg)}</b></div>
      <div>Club: {esc(club_name)}</div>
      <div>{esc(p.position)} • {esc(p.category)}</div>
      <div>Status: {esc(p.status)}</div>
      <div>Contract: <b>{esc(contract_exp)}</b></div>
      </div>
    <img class="qr" src="data:image/png;base64,{qr_b64}" alt="QR">
  </div>
<button class="btn" onclick="window.print()">Print / Save PDF</button>
</body></html>"""
    return HTMLResponse(content=page)
def ensure_applications_table(db: Session):
    id_pk = "SERIAL PRIMARY KEY" if db.bind.dialect.name == "postgresql" else "INTEGER PRIMARY KEY AUTOINCREMENT"
    db.execute(text(f"""
        CREATE TABLE IF NOT EXISTS registration_applications (
            id {id_pk},
            app_type VARCHAR(16) NOT NULL,
            payload_json TEXT NOT NULL,
            asset_url TEXT,
            receipt_url TEXT,
            status VARCHAR(16) NOT NULL DEFAULT 'PENDING',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """))
    db.commit()

def validate_club_png(raw_bytes: bytes):
    if not raw_bytes or raw_bytes[:8] != b"\x89PNG\r\n\x1a\n":
        raise HTTPException(status_code=400, detail="Club logo must be a valid PNG file (.png).")

def validate_white_passport(raw_bytes: bytes):
    import io
    try:
        from PIL import Image
    except ImportError:
        raise HTTPException(status_code=500, detail="Pillow is required in requirements.txt for passport background checks.")
    try:
        img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
    except Exception:
        raise HTTPException(status_code=400, detail="Passport must be a valid image file.")
    w, h = img.size
    if w < 40 or h < 40:
        raise HTTPException(status_code=400, detail="Passport image is too small.")
    border_pixels = []
    step_x = max(1, w // 30)
    step_y = max(1, h // 30)
    top_band = max(2, int(h * 0.12))
    side_band = max(2, int(w * 0.12))
    for x in range(0, w, step_x):
        for y in range(0, top_band, max(1, top_band // 4)):
            border_pixels.append(img.getpixel((x, y)))
    for y in range(0, int(h * 0.65), step_y):
        for x in list(range(0, side_band, max(1, side_band // 3))) + list(range(w - side_band, w, max(1, side_band // 3))):
            border_pixels.append(img.getpixel((x, y)))
    white_count = sum(1 for (r, g, b) in border_pixels if r >= 220 and g >= 220 and b >= 220 and max(r, g, b) - min(r, g, b) <= 25)
    if not border_pixels or (white_count / len(border_pixels)) < 0.72:
        raise HTTPException(status_code=400, detail="Passport photo must have a plain white background.")

@app.post("/api/public/apply")
async def submit_paid_application(
    request: Request,
    db: Session = Depends(get_db),
):
    import json, uuid
    ensure_applications_table(db)
    form = await request.form()
    app_type = str(form.get("app_type") or "").strip().lower()
    if app_type not in ("club", "player", "coach"):
        raise HTTPException(status_code=400, detail="Application type must be club, player or coach.")
    receipt = form.get("receipt")
    if app_type != "coach" and (receipt is None or not getattr(receipt, "filename", None)):
        raise HTTPException(status_code=400, detail="Please upload evidence of payment.")
    asset = form.get("asset")
    if asset is None or not getattr(asset, "filename", None):
        raise HTTPException(status_code=400, detail="Club logo (.png) or player passport photo is required.")

    asset_bytes = await asset.read()
    await asset.seek(0)
    if app_type == "club":
        fname = (asset.filename or "").lower()
        if not fname.endswith(".png"):
            raise HTTPException(status_code=400, detail="Club logo must end in .png.")
        validate_club_png(asset_bytes)
    elif app_type == "player":
        validate_white_passport(asset_bytes)
    else:
        # Coaches may upload a portrait or coaching certificate image.
        try:
            from PIL import Image
            import io
            Image.open(io.BytesIO(asset_bytes)).verify()
        except Exception:
            raise HTTPException(status_code=400, detail="Coach attachment must be a valid image file.")

    tag = uuid.uuid4().hex[:10].upper()
    receipt_url = await upload_image_asset(receipt, "worldclassqwallo/receipts", f"RCP-{tag}", "uploads/receipts") if receipt is not None and getattr(receipt, "filename", None) else None
    folder = "worldclassqwallo/clubs" if app_type == "club" else ("worldclassqwallo/coaches" if app_type == "coach" else "worldclassqwallo/players")
    local_dir = "uploads/clubs" if app_type == "club" else ("uploads/coaches" if app_type == "coach" else "uploads/players")
    asset_url = await upload_image_asset(asset, folder, f"APP-{tag}", local_dir)
    fee_ngn = 2000 if app_type == "club" else (1000 if app_type == "player" else 0)
    payload = {
        "name": str(form.get("name") or "").strip(),
        "code": str(form.get("code") or "").strip().upper()[:5],
        "category_scope": str(form.get("category_scope") or "Both").strip(),
        "founded_year": str(form.get("founded_year") or "Unverified").strip(),
        "club_code": str(form.get("club_code") or "").strip().upper(),
        "position": str(form.get("position") or "Midfielder").strip(),
        "category": str(form.get("category") or "Senior").strip(),
        "date_of_birth": str(form.get("date_of_birth") or "").strip(),
        "indigene_lga": str(form.get("indigene_lga") or "Aliero").strip(),
        "contract_expiration": str(form.get("contract_expiration") or "").strip(),
        "phone": str(form.get("phone") or "").strip(),
        "payment_ref": str(form.get("payment_ref") or "").strip(),
        "fee_ngn": fee_ngn,
        "role": str(form.get("role") or "Coach").strip()[:40],
        "qualification": str(form.get("qualification") or "").strip()[:160],
        "experience": str(form.get("experience") or "").strip()[:120],
    }
    if not payload["name"]:
        raise HTTPException(status_code=400, detail="Name is required.")
    if app_type != "coach" and not payload["payment_ref"]:
        raise HTTPException(status_code=400, detail="Payment reference is required.")
    db.execute(
        text("""
            INSERT INTO registration_applications (app_type, payload_json, asset_url, receipt_url, status)
            VALUES (:t, :p, :a, :r, 'PENDING')
        """),
        {"t": app_type, "p": json.dumps(payload), "a": asset_url, "r": receipt_url},
    )
    db.commit()
    return {"reference": f"APP-{tag}", "fee_ngn": fee_ngn, "status": "PENDING"}

@app.get("/api/admin/applications")
def list_pending_applications(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    import json
    require_roles(user, ["Super Administrator", "Registration Administrator"])
    ensure_applications_table(db)
    rows = db.execute(text("""
        SELECT id, app_type, payload_json, asset_url, receipt_url, status, created_at
        FROM registration_applications
        WHERE status = 'PENDING'
        ORDER BY id DESC
    """)).fetchall()
    return [
        {
            "id": r[0],
            "app_type": r[1],
            "data": json.loads(r[2] or "{}"),
            "asset_url": r[3],
            "receipt_url": r[4],
            "status": r[5],
            "created_at": str(r[6]),
        }
        for r in rows
    ]

@app.post("/api/admin/applications/{app_id}/approve")
def approve_application(
    app_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    import json
    from datetime import datetime
    require_roles(user, ["Super Administrator", "Registration Administrator"])
    ensure_applications_table(db)
    row = db.execute(
        text("SELECT app_type, payload_json, asset_url, status FROM registration_applications WHERE id = :i"),
        {"i": app_id},
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Application not found.")
    if row[3] != "PENDING":
        raise HTTPException(status_code=400, detail="Application already processed.")
    app_type, raw_json, asset_url, _ = row
    d = json.loads(raw_json or "{}")
    today = date.today()
    if app_type == "coach":
        id_pk = "SERIAL PRIMARY KEY" if db.bind.dialect.name == "postgresql" else "INTEGER PRIMARY KEY AUTOINCREMENT"
        db.execute(text(f"""CREATE TABLE IF NOT EXISTS wq_coaches (id {id_pk}, full_name VARCHAR(150) NOT NULL, role VARCHAR(60) DEFAULT 'Coach', phone VARCHAR(30) DEFAULT '', qualification VARCHAR(160) DEFAULT '', experience VARCHAR(120) DEFAULT '', club_code VARCHAR(10) DEFAULT '', photo_url TEXT, approved_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)"""))
        db.execute(text("INSERT INTO wq_coaches (full_name, role, phone, qualification, experience, club_code, photo_url) VALUES (:n,:role,:phone,:q,:e,:club,:photo)"), {"n":d.get("name"),"role":d.get("role") or "Coach","phone":d.get("phone") or "","q":d.get("qualification") or "","e":d.get("experience") or "","club":d.get("club_code") or "","photo":asset_url})
        db.commit()
        created_ref = f"COACH-{app_id}"
        direct_route = "/"
    elif app_type == "club":
        code = (d.get("code") or d.get("name", "CLB")[:3]).upper()[:5]
        existing = db.query(Club).filter(Club.code == code).first()
        if existing:
            raise HTTPException(status_code=400, detail=f"Club code '{code}' already exists.")
        club = Club(
            name=d["name"],
            code=code,
            category_scope=d.get("category_scope") or "Both",
            founded_year=d.get("founded_year") or "Unverified",
            history="",
            achievements="",
            logo_path=asset_url,
        )
        db.add(club)
        db.commit()
        db.refresh(club)
        created_ref = club.code
        direct_route = f"/?club={club.code}"
    else:
        club = db.query(Club).filter(Club.code == (d.get("club_code") or "").upper()).first()
        if not club:
            raise HTTPException(status_code=400, detail=f"Club code '{d.get('club_code')}' not found — approve the club first.")
        dob_clean = (d.get("date_of_birth") or "").strip()
        if "/" in dob_clean:
            dob = datetime.strptime(dob_clean, "%m/%d/%Y").date()
            dob_clean = dob.isoformat()
        else:
            dob = date.fromisoformat(dob_clean)
        age = today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
        cat = normalize_category(d.get("category") or "Senior")
        if cat == "U17" and age >= 17:
            raise HTTPException(status_code=400, detail=f"U17 player must be under 17 (age {age}).")
        if age < 10 or age > 55:
            raise HTTPException(status_code=400, detail=f"Player age must be 10-55 (age {age}).")
        count = db.query(Player).count() + 1
        reg_number = f"AFA-{club.code}-{today.year}-{count:04d}"
        while db.query(Player).filter(Player.registration_number == reg_number).first():
            count += 1
            reg_number = f"AFA-{club.code}-{today.year}-{count:04d}"
        player = Player(
            registration_number=reg_number,
            full_name=d["name"],
            club_id=club.id,
            position=d.get("position") or "Midfielder",
            category=cat,
            date_of_birth=dob,
            indigene_lga=d.get("indigene_lga") or "Aliero",
            registration_date=today,
            expiry_date=date(today.year + 3, today.month, min(today.day, 28)),
            status="ACTIVE",
            photo_path=asset_url,
        )
        db.add(player)
        db.commit()
        db.refresh(player)
        contract_exp = str(d.get("contract_expiration") or "").strip()
        if contract_exp:
            db.execute(
                text("UPDATE players SET contract_expiration = :ce WHERE id = :pid"),
                {"ce": contract_exp, "pid": player.id},
            )
            db.commit()
    if app_type == "player":
        created_ref = reg_number
        direct_route = f"/print-id-card/{reg_number}"
    db.execute(text("UPDATE registration_applications SET status = 'APPROVED' WHERE id = :i"), {"i": app_id})
    db.commit()
    return {"approved": True, "created_ref": created_ref, "direct_route": direct_route}

@app.post("/api/admin/applications/{app_id}/reject")
def reject_application(app_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_roles(user, ["Super Administrator", "Registration Administrator"])
    ensure_applications_table(db)
    row = db.execute(text("SELECT status FROM registration_applications WHERE id = :i"), {"i": app_id}).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Application not found.")
    if row[0] != "PENDING":
        raise HTTPException(status_code=400, detail="Application already processed.")
    db.execute(text("UPDATE registration_applications SET status = 'REJECTED' WHERE id = :i"), {"i": app_id})
    db.commit()
    return {"rejected": True, "id": app_id}

def migrate_legacy_competitions_and_matches(db: Session):
    """One-time, idempotent import of old competition/match records into Match Centre."""
    already_done = db.execute(
        text("SELECT migration_key FROM wq_migration_state WHERE migration_key = 'legacy_matchcenter_v1'")
    ).fetchone()
    if already_done:
        return
    legacy_competitions = db.query(Competition).order_by(Competition.id.asc()).all()
    competition_map = {}

    def normalize_legacy_format(value):
        value = (value or "").strip().lower().replace("_", " ").replace("-", " ")
        if "league" in value:
            return "league"
        if "knockout" in value and ("group" in value or "stage" in value):
            return "group_knockout"
        if "knockout" in value or "cup" in value:
            return "knockout"
        return "group"

    for legacy in legacy_competitions:
        linked = db.execute(
            text("SELECT id FROM wq_competitions WHERE legacy_competition_id = :legacy_id"),
            {"legacy_id": legacy.id},
        ).fetchone()
        if linked:
            competition_map[legacy.id] = linked[0]
            continue
        same_name = db.execute(
            text("SELECT id FROM wq_competitions WHERE lower(name) = lower(:name) ORDER BY id LIMIT 1"),
            {"name": legacy.name.strip()},
        ).fetchone()
        if same_name:
            new_id = same_name[0]
            db.execute(
                text("UPDATE wq_competitions SET legacy_competition_id = :legacy_id WHERE id = :id AND legacy_competition_id IS NULL"),
                {"legacy_id": legacy.id, "id": new_id},
            )
        else:
            new_id = db.execute(
                text("""
                    INSERT INTO wq_competitions (name, format, town, legacy_competition_id)
                    VALUES (:name, :format, 'Aliero', :legacy_id)
                    RETURNING id
                """),
                {"name": legacy.name.strip()[:120], "format": normalize_legacy_format(legacy.format_type), "legacy_id": legacy.id},
            ).scalar()
        competition_map[legacy.id] = new_id

    legacy_matches = db.query(Match).order_by(Match.id.asc()).all()
    for legacy_match in legacy_matches:
        exists = db.execute(
            text("SELECT id FROM wq_matches WHERE legacy_match_id = :legacy_id"),
            {"legacy_id": legacy_match.id},
        ).fetchone()
        if exists:
            continue
        new_competition_id = competition_map.get(legacy_match.competition_id)
        if not new_competition_id:
            continue
        home_exists = db.query(Club.id).filter(Club.id == legacy_match.home_club_id).first()
        away_exists = db.query(Club.id).filter(Club.id == legacy_match.away_club_id).first()
        if not home_exists or not away_exists:
            continue
        fmt = db.execute(
            text("SELECT format FROM wq_competitions WHERE id = :id"),
            {"id": new_competition_id},
        ).scalar() or "group"
        old_status = (legacy_match.status or "SCHEDULED").strip().upper()
        status = {
            "SCHEDULED": "UPCOMING", "COMPLETED": "FT", "FINISHED": "FT",
            "FULL TIME": "FT", "FULL_TIME": "FT", "HALF TIME": "HT",
            "HALF_TIME": "HT",
        }.get(old_status, old_status)
        if status not in ("UPCOMING", "LIVE", "HT", "FT", "POSTPONED", "CANCELLED"):
            status = "UPCOMING"
        group_name = (legacy_match.group_name or "").strip()
        if fmt == "league":
            group_name = "League"
        elif not group_name:
            stage = (legacy_match.stage or "").strip()
            group_name = stage if stage and stage.lower() != "league match" else "Group A"
        duplicate = db.execute(
            text("""
                SELECT id FROM wq_matches
                WHERE competition_id = :cid AND match_date = :md
                  AND home_club_id = :hid AND away_club_id = :aid
                  AND group_name = :grp
                ORDER BY id LIMIT 1
            """),
            {"cid": new_competition_id, "md": str(legacy_match.match_date), "hid": legacy_match.home_club_id,
             "aid": legacy_match.away_club_id, "grp": group_name},
        ).fetchone()
        if duplicate:
            db.execute(
                text("UPDATE wq_matches SET legacy_match_id = :legacy_id WHERE id = :id AND legacy_match_id IS NULL"),
                {"legacy_id": legacy_match.id, "id": duplicate[0]},
            )
            continue
        db.execute(
            text("""
                INSERT INTO wq_matches (
                    competition_id, group_name, match_date, kickoff_time,
                    home_club_id, away_club_id, home_score, away_score,
                    home_scorers, away_scorers, home_assists, away_assists,
                    status, legacy_match_id, legacy_match_report
                ) VALUES (
                    :cid, :grp, :md, :mt, :hid, :aid, :hs, :ascore,
                    '', '', '', '', :status, :legacy_id, :report
                )
            """),
            {"cid": new_competition_id, "grp": group_name,
             "md": str(legacy_match.match_date), "mt": str(legacy_match.kickoff_time or "16:00"),
             "hid": legacy_match.home_club_id, "aid": legacy_match.away_club_id,
             "hs": legacy_match.home_score, "ascore": legacy_match.away_score,
             "status": status, "legacy_id": legacy_match.id,
             "report": legacy_match.match_report or ""},
        )
    db.execute(text("""
        INSERT INTO wq_migration_state (migration_key)
        VALUES ('legacy_matchcenter_v1')
        ON CONFLICT (migration_key) DO NOTHING
    """))
    db.commit()


def ensure_matchcenter_tables(db: Session):
    id_pk = "SERIAL PRIMARY KEY" if db.bind.dialect.name == "postgresql" else "INTEGER PRIMARY KEY AUTOINCREMENT"
    db.execute(text(f"""
        CREATE TABLE IF NOT EXISTS wq_competitions (
            id {id_pk},
            name VARCHAR(120) NOT NULL UNIQUE,
            format VARCHAR(16) NOT NULL DEFAULT 'group',
            town VARCHAR(60) NOT NULL DEFAULT 'Aliero',
            legacy_competition_id INTEGER
        )
    """))
    db.execute(text(f"""
        CREATE TABLE IF NOT EXISTS wq_matches (
            id {id_pk},
            competition_id INTEGER NOT NULL,
            group_name VARCHAR(40) NOT NULL DEFAULT 'League',
            match_date VARCHAR(20) NOT NULL,
            kickoff_time VARCHAR(20) NOT NULL,
            home_club_id INTEGER NOT NULL,
            away_club_id INTEGER NOT NULL,
            home_score INTEGER,
            away_score INTEGER,
            home_scorers TEXT DEFAULT '',
            away_scorers TEXT DEFAULT '',
            home_assists TEXT DEFAULT '',
            away_assists TEXT DEFAULT '',
            status VARCHAR(16) NOT NULL DEFAULT 'UPCOMING',
            legacy_match_id INTEGER,
            legacy_match_report TEXT DEFAULT ''
        )
    """))
    # Safe additive migration for databases created by earlier versions.
    match_columns = {column["name"] for column in inspect(db.bind).get_columns("wq_matches")}
    for column_name, sql_type in (
        ("home_assists", "TEXT DEFAULT ''"),
        ("away_assists", "TEXT DEFAULT ''"),
        ("legacy_match_id", "INTEGER"),
        ("legacy_match_report", "TEXT DEFAULT ''"),
    ):
        if column_name not in match_columns:
            db.execute(text(f"ALTER TABLE wq_matches ADD COLUMN {column_name} {sql_type}"))
    competition_columns = {column["name"] for column in inspect(db.bind).get_columns("wq_competitions")}
    if "legacy_competition_id" not in competition_columns:
        db.execute(text("ALTER TABLE wq_competitions ADD COLUMN legacy_competition_id INTEGER"))
    db.execute(text(f"""
        CREATE TABLE IF NOT EXISTS wq_match_player_stats (
            id {id_pk},
            match_id INTEGER NOT NULL,
            player_id INTEGER NOT NULL,
            goals INTEGER NOT NULL DEFAULT 0,
            assists INTEGER NOT NULL DEFAULT 0,
            UNIQUE(match_id, player_id)
        )
    """))
    db.execute(text("""
        CREATE TABLE IF NOT EXISTS wq_migration_state (
            migration_key VARCHAR(80) PRIMARY KEY,
            completed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """))
    db.commit()
    defaults = [
        ("Aliero Champions League 2026", "group", "Aliero"),
        ("Aliero Premier League", "league", "Aliero"),
        ("Aliero FA Cup", "group", "Aliero"),
    ]
    for cname, cfmt, ctown in defaults:
        db.execute(
            text("""
                INSERT INTO wq_competitions (name, format, town)
                VALUES (:n, :f, :t)
                ON CONFLICT (name) DO NOTHING
            """),
            {"n": cname, "f": cfmt, "t": ctown},
        )
    rows = db.execute(text("SELECT id, name FROM wq_competitions")).fetchall()
    for cid, cname in rows:
        updated = cname.strip()
        if "champions league" not in updated.lower():
            updated = updated.replace("2026", "").replace("  ", " ").strip()
        if "aliero" not in updated.lower():
            updated = f"Aliero {updated}".strip()
        if updated != cname:
            try:
                db.execute(
                    text("UPDATE wq_competitions SET name = :n WHERE id = :i"),
                    {"n": updated, "i": cid},
                )
            except Exception:
                db.rollback()
    db.commit()
    migrate_legacy_competitions_and_matches(db)

@app.get("/api/public/matchcenter")
def get_matchcenter(competition_id: Optional[int] = None, db: Session = Depends(get_db)):
    ensure_matchcenter_tables(db)
    comps = [
        {"id": r[0], "name": r[1], "format": r[2], "town": r[3]}
        for r in db.execute(text("SELECT id, name, format, town FROM wq_competitions ORDER BY id ASC")).fetchall()
    ]
    active = next((c for c in comps if c["id"] == competition_id), None)
    if not active and comps:
        active = next((c for c in comps if "champions league" in c["name"].lower()), comps[0])

    if not active:
        return {"competitions": [], "active": None, "matches": [], "tables": []}

        clubs_map = {
        c.id: {
            "id": c.id,
            "name": c.name,
            "code": c.code,
            "logo": format_media_url(c.logo_path) if c.logo_path else None,
        }
        for c in db.query(Club).all()
    }

    mrows = db.execute(
        text("""
            SELECT id, group_name, match_date, kickoff_time,
                   home_club_id, away_club_id, home_score, away_score,
                   home_scorers, away_scorers, home_assists, away_assists, status
            FROM wq_matches
            WHERE competition_id = :cid
            ORDER BY match_date ASC, kickoff_time ASC, id ASC
        """),
        {"cid": active["id"]},
    ).fetchall()

    matches = []
    buckets = {}
    for r in mrows:
        mid, grp, mdate, mtime, hid, aid, hs, ascore, hsc, asc, ha, aa, st = r
        gname = "League" if active["format"] == "league" else (grp.strip() or "Group A")
        home = clubs_map.get(hid, {"id": hid, "name": "TBD", "code": "TBD", "logo": "/static/wq_logo.png"})
        away = clubs_map.get(aid, {"id": aid, "name": "TBD", "code": "TBD", "logo": "/static/wq_logo.png"})
        matches.append({
            "id": mid,
            "group_name": gname,
            "match_date": mdate,
            "kickoff_time": mtime,
            "home": home,
            "away": away,
            "home_score": hs,
            "away_score": ascore,
            "home_scorers": [x.strip() for x in re.split(r"[,;]", hsc or "") if x.strip()],
            "away_scorers": [x.strip() for x in re.split(r"[,;]", asc or "") if x.strip()],
            "home_assists": [x.strip() for x in re.split(r"[,;]", ha or "") if x.strip()],
            "away_assists": [x.strip() for x in re.split(r"[,;]", aa or "") if x.strip()],
            "status": st,
        })
        # Group-stage competitions show tables only for actual groups; knockout rounds
        # remain visible as fixtures but must not create misleading mini-tables.
        is_table_match = (
            active["format"] == "league"
            or (
                active["format"] in ("group", "group_knockout", "groups")
                and grp.strip().lower().startswith("group")
            )
        )
        if not is_table_match:
            continue
        grp_table = buckets.setdefault(gname, {})
        for side in (home, away):
            grp_table.setdefault(side["id"], {
                "club_id": side["id"],
                "name": side["name"],
                "logo": side["logo"],
                "p": 0, "w": 0, "d": 0, "l": 0, "gf": 0, "ga": 0, "pts": 0,
            })
        if st.upper() in ("FT", "FINISHED") and hs is not None and ascore is not None:
            ht = grp_table[home["id"]]
            at = grp_table[away["id"]]
            ht["p"] += 1
            at["p"] += 1
            ht["gf"] += int(hs)
            ht["ga"] += int(ascore)
            at["gf"] += int(ascore)
            at["ga"] += int(hs)
            if int(hs) > int(ascore):
                ht["w"] += 1
                ht["pts"] += 3
                at["l"] += 1
            elif int(hs) < int(ascore):
                at["w"] += 1
                at["pts"] += 3
                ht["l"] += 1
            else:
                ht["d"] += 1
                at["d"] += 1
                ht["pts"] += 1
                at["pts"] += 1

    tables = []
    for gname in sorted(buckets.keys()):
        standings = sorted(
            buckets[gname].values(),
            key=lambda x: (-x["pts"], -(x["gf"] - x["ga"]), -x["gf"], x["name"]),
        )
        tables.append({"name": gname, "rows": standings})

    return {
        "competitions": comps,
        "active": active,
        "matches": matches,
        "tables": tables,
    }

def build_match_stat_rows(db: Session, home_club_id: int, away_club_id: int,
                           home_scorers: str, away_scorers: str,
                           home_assists: str, away_assists: str,
                           status: str):
    """Resolve entered scorer/assist names to registered players for this match."""
    if status != "FT":
        return []
    totals = {}

    def resolve_names(raw_names: str, club_id: int, stat_name: str):
        names = [name.strip() for name in re.split(r"[,;]", raw_names or "") if name.strip()]
        for name in names:
            matches = db.query(Player).filter(
                Player.club_id == club_id,
                Player.full_name.ilike(name)
            ).all()
            if len(matches) != 1:
                if not matches:
                    raise HTTPException(
                        status_code=400,
                        detail=f'{stat_name} "{name}" is not a registered player of the selected club.'
                    )
                raise HTTPException(
                    status_code=400,
                    detail=f'More than one registered player named "{name}" belongs to the selected club. Resolve the duplicate names before recording stats.'
                )
            player_id = matches[0].id
            totals.setdefault(player_id, {"goals": 0, "assists": 0})
            totals[player_id][stat_name] += 1

    resolve_names(home_scorers, home_club_id, "goals")
    resolve_names(away_scorers, away_club_id, "goals")
    resolve_names(home_assists, home_club_id, "assists")
    resolve_names(away_assists, away_club_id, "assists")
    return [
        {"player_id": player_id, "goals": values["goals"], "assists": values["assists"]}
        for player_id, values in totals.items()
    ]


def replace_match_stat_rows(db: Session, match_id: int, rows):
    """Idempotently replace a match's goal/assist totals; never records appearances/cards."""
    db.execute(text("DELETE FROM wq_match_player_stats WHERE match_id = :mid"), {"mid": match_id})
    for row in rows:
        db.execute(
            text("""
                INSERT INTO wq_match_player_stats (match_id, player_id, goals, assists)
                VALUES (:mid, :pid, :goals, :assists)
            """),
            {"mid": match_id, "pid": row["player_id"], "goals": row["goals"], "assists": row["assists"]},
        )


@app.post("/api/admin/matchcenter/match")
async def admin_save_match(
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_roles(user, ["Super Administrator", "Registration Administrator", "Competition Administrator", "News/Media Administrator"])
    ensure_matchcenter_tables(db)
    form = await request.form()
    mid = str(form.get("match_id") or "").strip()
    try:
        cid = int(form.get("competition_id") or 0)
        hid = int(form.get("home_club_id") or 0)
        aid = int(form.get("away_club_id") or 0)
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="Competition and both clubs must be selected.")
    grp = str(form.get("group_name") or "Group A").strip()
    mdate = str(form.get("match_date") or str(date.today())).strip()
    mtime = str(form.get("kickoff_time") or "4:00 PM").strip()
    hs_raw = str(form.get("home_score") or "").strip()
    as_raw = str(form.get("away_score") or "").strip()
    hs = int(hs_raw) if hs_raw.isdigit() else None
    ascore = int(as_raw) if as_raw.isdigit() else None
    hsc = str(form.get("home_scorers") or "").strip()
    asc = str(form.get("away_scorers") or "").strip()
    ha = str(form.get("home_assists") or "").strip()
    aa = str(form.get("away_assists") or "").strip()
    st = str(form.get("status") or "UPCOMING").strip().upper()
    st = {"SCHEDULED": "UPCOMING", "COMPLETED": "FT", "FINISHED": "FT", "FULL TIME": "FT"}.get(st, st)
    if st not in ("UPCOMING", "LIVE", "HT", "FT", "POSTPONED", "CANCELLED"):
        raise HTTPException(status_code=400, detail="Invalid match status.")
    if cid <= 0 or not db.execute(text("SELECT id FROM wq_competitions WHERE id = :i"), {"i": cid}).fetchone():
        raise HTTPException(status_code=400, detail="Choose a valid competition.")
    if hid <= 0 or aid <= 0 or hid == aid:
        raise HTTPException(status_code=400, detail="Choose two different clubs.")
    if not db.query(Club).filter(Club.id == hid).first() or not db.query(Club).filter(Club.id == aid).first():
        raise HTTPException(status_code=400, detail="One of the selected clubs does not exist.")
    if not mdate:
        raise HTTPException(status_code=400, detail="Match date is required.")
    if hs is not None and hs < 0 or ascore is not None and ascore < 0:
        raise HTTPException(status_code=400, detail="Scores cannot be negative.")
    if st == "FT" and (hs is None or ascore is None):
        raise HTTPException(status_code=400, detail="Enter both scores before marking a match full-time.")
    if not grp:
        grp = "League"
    if st == "FT":
        home_goal_names = [name.strip() for name in re.split(r"[,;]", hsc) if name.strip()]
        away_goal_names = [name.strip() for name in re.split(r"[,;]", asc) if name.strip()]
        home_assist_names = [name.strip() for name in re.split(r"[,;]", ha) if name.strip()]
        away_assist_names = [name.strip() for name in re.split(r"[,;]", aa) if name.strip()]
        if len(home_goal_names) != hs or len(away_goal_names) != ascore:
            raise HTTPException(
                status_code=400,
                detail="For a Full-time result, enter one registered goalscorer name for every goal. Repeat a name if the player scored more than once."
            )
        if len(home_assist_names) > hs or len(away_assist_names) > ascore:
            raise HTTPException(status_code=400, detail="The number of assists cannot exceed the team's goals.")
    stat_rows = build_match_stat_rows(db, hid, aid, hsc, asc, ha, aa, st)
    if mid.isdigit():
        result = db.execute(
            text("""
                UPDATE wq_matches
                SET competition_id=:cid, group_name=:grp, match_date=:md, kickoff_time=:mt,
                    home_club_id=:hid, away_club_id=:aid, home_score=:hs, away_score=:ascore,
                    home_scorers=:hsc, away_scorers=:asc,
                    home_assists=:ha, away_assists=:aa, status=:st
                WHERE id=:mid
            """),
            {"cid":cid,"grp":grp,"md":mdate,"mt":mtime,"hid":hid,"aid":aid,"hs":hs,"ascore":ascore,"hsc":hsc,"asc":asc,"ha":ha,"aa":aa,"st":st,"mid":int(mid)},
        )
        if result.rowcount == 0:
            raise HTTPException(status_code=404, detail="Match not found.")
    else:
        db.execute(
            text("""
                INSERT INTO wq_matches (
                    competition_id, group_name, match_date, kickoff_time,
                    home_club_id, away_club_id, home_score, away_score,
                    home_scorers, away_scorers, home_assists, away_assists, status
                ) VALUES (:cid, :grp, :md, :mt, :hid, :aid, :hs, :ascore, :hsc, :asc, :ha, :aa, :st)
            """),
            {"cid":cid,"grp":grp,"md":mdate,"mt":mtime,"hid":hid,"aid":aid,"hs":hs,"ascore":ascore,"hsc":hsc,"asc":asc,"ha":ha,"aa":aa,"st":st},
        )
    db.commit()
    if mid.isdigit():
        saved_id = int(mid)
        action = "UPDATE_MATCH"
    else:
        saved_id = db.execute(text("SELECT MAX(id) FROM wq_matches")).scalar()
        action = "CREATE_MATCH"
    replace_match_stat_rows(db, saved_id, stat_rows)
    db.commit()
    log_audit(db, user.username, action, f"Match #{saved_id}", f"{st}: {hs if hs is not None else '-'}-{ascore if ascore is not None else '-'}")
    return {"saved": True, "id": saved_id, "stats_updated": st == "FT"}


@app.delete("/api/admin/matchcenter/match/{match_id}")
def delete_matchcenter_match(
    match_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_roles(user, ["Super Administrator", "Competition Administrator"])
    ensure_matchcenter_tables(db)
    result = db.execute(text("DELETE FROM wq_matches WHERE id = :i"), {"i": match_id})
    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail="Match not found.")
    db.execute(text("DELETE FROM wq_match_player_stats WHERE match_id = :i"), {"i": match_id})
    db.commit()
    log_audit(db, user.username, "DELETE_MATCH", f"Match #{match_id}", "Deleted match-centre fixture and its automatic goal/assist totals")
    return {"deleted": True, "id": match_id}


def ensure_news_table(db: Session):
    id_pk = "SERIAL PRIMARY KEY" if db.bind.dialect.name == "postgresql" else "INTEGER PRIMARY KEY AUTOINCREMENT"
    db.execute(text(f"""
        CREATE TABLE IF NOT EXISTS wq_news (
            id {id_pk},
            title VARCHAR(200) NOT NULL,
            body TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """))
    db.commit()

@app.get("/api/public/hub-news")
def get_hub_news(db: Session = Depends(get_db)):
    ensure_news_table(db)
    rows = db.execute(text("SELECT id, title, body, created_at FROM wq_news ORDER BY id DESC")).fetchall()
    return [{"id": r[0], "title": r[1], "body": r[2], "created_at": str(r[3])} for r in rows]

@app.post("/api/admin/hub-news")
async def save_hub_news(
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_roles(user, ["Super Administrator", "News/Media Administrator"])
    ensure_news_table(db)
    form = await request.form()
    nid = str(form.get("id") or "").strip()
    title = str(form.get("title") or "").strip()
    body = str(form.get("body") or "").strip()
    if not title or not body:
        raise HTTPException(status_code=400, detail="Title and story are required.")
    if nid.isdigit():
        db.execute(text("UPDATE wq_news SET title = :t, body = :b WHERE id = :i"), {"t": title, "b": body, "i": int(nid)})
    else:
        db.execute(text("INSERT INTO wq_news (title, body) VALUES (:t, :b)"), {"t": title, "b": body})
    db.commit()
    return {"saved": True}

@app.delete("/api/admin/hub-news/{nid}")
def delete_hub_news(
    nid: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_roles(user, ["Super Administrator", "News/Media Administrator"])
    ensure_news_table(db)
    db.execute(text("DELETE FROM wq_news WHERE id = :i"), {"i": nid})
    db.commit()
    return {"deleted": True}

@app.post("/api/admin/matchcenter/competition")
async def save_competition(
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_roles(user, ["Super Administrator", "Registration Administrator", "Competition Administrator"])
    ensure_matchcenter_tables(db)
    form = await request.form()
    cid = str(form.get("id") or "").strip()
    name = str(form.get("name") or "").strip()
    fmt = str(form.get("format") or "group").strip().lower()
    town = str(form.get("town") or "Aliero").strip()
    if fmt not in ("group", "league", "knockout", "group_knockout"):
        raise HTTPException(status_code=400, detail="Choose League, Group Stage, Knockout, or Group Stage + Knockout.")
    if not name:
        raise HTTPException(status_code=400, detail="Competition name is required.")
    if len(name) > 120 or len(town) > 60:
        raise HTTPException(status_code=400, detail="Competition name or town is too long.")
    duplicate = db.execute(
        text("SELECT id FROM wq_competitions WHERE lower(name) = lower(:n) AND id != :i"),
        {"n": name, "i": int(cid) if cid.isdigit() else -1},
    ).fetchone()
    if duplicate:
        raise HTTPException(status_code=409, detail="A competition with this name already exists.")
    if cid.isdigit():
        result = db.execute(
            text("UPDATE wq_competitions SET name = :n, format = :f, town = :t WHERE id = :i"),
            {"n": name, "f": fmt, "t": town, "i": int(cid)},
        )
        if result.rowcount == 0:
            raise HTTPException(status_code=404, detail="Competition not found.")
        saved_id = int(cid)
        action = "UPDATE_COMPETITION"
    else:
        db.execute(
            text("INSERT INTO wq_competitions (name, format, town) VALUES (:n, :f, :t)"),
            {"n": name, "f": fmt, "t": town},
        )
        saved_id = db.execute(
            text("SELECT id FROM wq_competitions WHERE name = :n"),
            {"n": name},
        ).scalar()
        action = "CREATE_COMPETITION"
    db.commit()
    log_audit(db, user.username, action, f"Competition #{saved_id}", name)
    return {"saved": True, "id": saved_id}


@app.delete("/api/admin/matchcenter/competition/{competition_id}")
def delete_matchcenter_competition(
    competition_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_roles(user, ["Super Administrator", "Competition Administrator"])
    ensure_matchcenter_tables(db)
    exists = db.execute(
        text("SELECT id, name FROM wq_competitions WHERE id = :i"),
        {"i": competition_id},
    ).fetchone()
    if not exists:
        raise HTTPException(status_code=404, detail="Competition not found.")
    match_count = db.execute(
        text("SELECT COUNT(*) FROM wq_matches WHERE competition_id = :i"),
        {"i": competition_id},
    ).scalar() or 0
    if match_count:
        raise HTTPException(
            status_code=409,
            detail=f"This competition has {match_count} match(es). Delete or move its matches before deleting the competition.",
        )
    db.execute(text("DELETE FROM wq_competitions WHERE id = :i"), {"i": competition_id})
    db.commit()
    log_audit(db, user.username, "DELETE_COMPETITION", f"Competition #{competition_id}", exists[1])
    return {"deleted": True, "id": competition_id}

SOCIAL_ITEMS = [
    ("wq-fb", "Facebook", "SOCIAL_FB"),
    ("wq-ig", "Instagram", "SOCIAL_IG"),
    ("wq-yt", "YouTube", "SOCIAL_YT"),
    ("wq-x", "X", "SOCIAL_X"),
    ("wq-tt", "TikTok", "SOCIAL_TT"),
    ("wq-th", "Threads", "SOCIAL_TH"),
]
from fastapi.responses import HTMLResponse

@app.get("/", response_class=HTMLResponse)
def serve_home():
    with open("static/index.html", "r", encoding="utf-8") as f:
        html = f.read()
    links = "".join(
        f'<a class="wq-soc {cls}" href="{os.getenv(env_key, "#")}" target="_blank" rel="noopener" aria-label="{label}"></a>'
        for cls, label, env_key in SOCIAL_ITEMS
    )
    footer = f'<footer class="wq-footer">{links}</footer>'
    return html.replace("</body>", f"{footer}</body>")
    
