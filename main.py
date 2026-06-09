import joblib
import requests as req
from urllib.parse import urlparse, unquote
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.middleware("http")
async def add_private_network_header(request: Request, call_next):
    if request.method == "OPTIONS":
        return JSONResponse(
            content={},
            headers={
                "Access-Control-Allow-Private-Network": "true",
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Methods": "*",
                "Access-Control-Allow-Headers": "*",
            }
        )
    response = await call_next(request)
    response.headers["Access-Control-Allow-Private-Network"] = "true"
    return response

# Load pipeline - chỉ cần tfidf và catboost, bỏ svd
tfidf     = joblib.load("model/tfidf_vectorizer_CatBoost_phrase3.joblib")
xgb_model = joblib.load("model/CatBoost_phrase3.joblib")

def load_list(filename):
    try:
        with open(filename, 'r', encoding='utf-8') as f:
            domains = set()
            for line in f:
                domain = line.strip().lower()
                if domain and not domain.startswith('#'):
                    domains.add(domain)
            return domains
    except FileNotFoundError:
        print(f"Warning: {filename} not found")
        return set()

WHITELIST = load_list("list/whitelist.txt")
BLACKLIST = load_list("list/blacklist.txt")

# =====================
# HELPER FUNCTIONS
# =====================
SHORTENERS = {
    "bit.ly", "tinyurl.com", "t.co", "ow.ly", "youtu.be",
    "goo.gl", "short.link", "rb.gy", "is.gd", "buff.ly",
    "canva.link", "form.gle"
}

def resolve_shortener(url: str) -> str:
    try:
        parsed = urlparse(url if "://" in url else "http://" + url)
        hostname = parsed.netloc.lower()
        if hostname.startswith("www."):
            hostname = hostname[4:]
        if hostname in SHORTENERS:
            resp = req.head(url, allow_redirects=True, timeout=3)
            return resp.url
    except:
        pass
    return url

def preprocess_url(raw_url):
    if raw_url is None:
        return ""
    s = str(raw_url).strip()
    if "://" not in s:
        parse_target = "http://" + s
    else:
        parse_target = s
    try:
        parsed = urlparse(parse_target)
        netloc = parsed.netloc or parsed.path
        if ":" in netloc:
            netloc = netloc.split(":")[0]
        if netloc.lower().startswith("www."):
            netloc = netloc[4:]
        path  = unquote(parsed.path or "")
        query = unquote(parsed.query or "")
        normalized = netloc.lower() + path.lower()
        if query:
            normalized += "?" + query.lower()
        return normalized
    except Exception:
        return s.lower()

# =====================
# API
# =====================
class URLRequest(BaseModel):
    url: str

@app.post("/predict")
def predict(request: URLRequest):
    original_url = request.url
    original_url = resolve_shortener(original_url)
    preprocessed = preprocess_url(original_url)

    # Extract hostname để check list
    parsed = urlparse(original_url if "://" in original_url else "http://" + original_url)
    hostname = parsed.netloc.lower()
    if hostname.startswith("www."):
        hostname = hostname[4:]
    if ":" in hostname:
        hostname = hostname.split(":")[0]

    # 1. Whitelist check
    if hostname in WHITELIST:
        return {"url": original_url, "label": "benign", "confidence": 1.0, "source": "whitelist"}

    # 2. Blacklist check
    if hostname in BLACKLIST:
        return {"url": original_url, "label": "malicious", "confidence": 1.0, "source": "blacklist"}

    # 3. ML model - TF-IDF thẳng vào CatBoost, không qua SVD
    tfidf_features = tfidf.transform([preprocessed])

    pred = xgb_model.predict(tfidf_features)[0]
    prob = xgb_model.predict_proba(tfidf_features)[0].max()

    return {
        "url": original_url,
        "label": "malicious" if pred == 1 else "benign",
        "confidence": round(float(prob), 4),
        "source": "model"
    }