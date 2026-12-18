from fastapi import FastAPI

app = FastAPI(title="System Architecture Capacity Planner")


@app.get("/health")
def health():
    return {"status": "ok"}