# System Architecture Capacity Planner

Enter your traffic (users, requests per second, read/write mix, storage) and get a sized,
priced and scored backend design: servers, cache, database replicas and queue, an itemised
monthly cost, and the limits that adding more machines cannot fix.

**Live demo:** https://capacity-planner-wine.vercel.app
(Free hosting. The first request after a quiet period can take up to a minute while the server wakes.)

![Planner](docs/screenshots/planner.png)

## What it does

- **Planner:** turns traffic numbers into a recommended architecture, a cost breakdown, scalability
  and availability scores, and plain-English reasons. A 3D blueprint redraws as you move the sliders.
- **Review my design:** set your own servers, replicas, cache and queue and see them scored live, with
  missing parts outlined in the 3D view and a comparison against the recommended design.
- **Stress test:** size a design for today's traffic, then raise the traffic from 1× to 100× to see
  where it first breaks, what to add, and which limits more machines cannot fix.
- **Interview practice:** questions about the design the planner recommends (why this many servers,
  what breaks at 10× traffic, what happens if the primary database fails). The engine writes the
  questions and the key points. The AI only checks your wording against them, with keyword matching
  as a fallback.
- **How it works:** every assumption, formula and price source, read live from the backend.
- **AI features (Gemini):** describe your app in one sentence, get a written summary of a plan, and get
  a written critique of a design.

![Review](docs/screenshots/review.png)
![Stress test](docs/screenshots/stress.png)

## How it is built

The numbers come from a deterministic engine, never from the AI. The AI only reads and explains.

- **Engine** (`backend/app/engine`): sizing, bottleneck detection, cost, scoring, design review,
  stress test and practice questions. Plain functions covered by unit tests.
- **Assumptions** (`backend/app/assumptions.py`): every constant in one place, documented in
  [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md) and shown on the How it works page.
- **AI layer** (`backend/app/ai`): a Gemini provider that retries across several models.
  - *Grounding check:* an AI-written summary, critique or marking comment is rejected if it contains
    a number that is not in the engine's output.
  - *Fallbacks:* if the AI is busy, over budget or rejected, a rule-based parser, a template summary
    or keyword matching is used, so the site always works.
- **Hardening:** per-visitor rate limits, a daily AI call budget, caching of AI answers, input limits
  and CORS restricted to the frontend.

## Tech stack

Python 3.11, FastAPI, Pydantic, pytest · React, Vite, Tailwind CSS, React Router, React Three Fiber
(three.js), Recharts · Google Gemini API · Render and Vercel

## API

| Endpoint | What it does | Uses AI |
|---|---|---|
| `GET /health` | Health check | No |
| `GET /model` | Every assumption, formula and price | No |
| `POST /plan` | Architecture, cost and scores for given traffic | No |
| `POST /check` | Engine review of a design | No |
| `POST /stress` | One design reviewed at many traffic levels | No |
| `POST /practice/questions` | Interview questions for a design | No |
| `POST /practice/grade` | Marks a written answer against the key points | Yes, with keyword fallback |
| `POST /parse` | Plain-English description to inputs | Yes, with rule-based fallback |
| `POST /explain` | Written summary of a plan | Yes, with template fallback |
| `POST /review` | Written critique of a design | Yes, with template fallback |

Interactive docs are at `/docs` when the backend is running.

## Run it locally

Backend:

    cd backend
    python -m venv venv
    .\venv\Scripts\Activate.ps1        # macOS/Linux: source venv/bin/activate
    pip install -r requirements-dev.txt
    copy .env.example .env             # macOS/Linux: cp .env.example .env
    uvicorn app.main:app --reload

The app works without a Gemini key, using the fallbacks. To enable the AI features, put a key from
Google AI Studio in `backend/.env` as `GEMINI_API_KEY`.

Frontend (in a second terminal):

    cd frontend
    npm install
    copy .env.example .env             # macOS/Linux: cp .env.example .env
    npm run dev

Open http://localhost:5173.

## Tests

    cd backend
    pytest

72 tests cover sizing, cost, scoring, bottlenecks, the API, input validation, rate limiting, caching,
the grounding check, the practice questions and every AI fallback path. The AI is replaced by a fake
provider in tests, so they run offline and cost nothing.

## Limitations

These figures are planning estimates, not benchmarks.

- Capacity numbers (for example 500 requests per second per server) are assumptions, not measurements.
- Every request is assumed to cause one database query, with one primary database and no sharding.
- Prices are AWS on-demand list prices for us-east-1 and leave out data transfer, backups and discounts.
- Availability assumes independent failures, which overstates real availability.
- Scores are heuristics for comparing designs.
- Practice answers are marked against fixed key points. The keyword fallback is cruder than the AI.

See [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md) for the full list.