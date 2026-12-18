"""
Every number the engine uses lives here.
Each value must be documented in docs/ASSUMPTIONS.md with its reasoning.
These are starting estimates, not measured facts. Adjust them as you research.
"""

# --- Application servers ---
RPS_PER_SERVER = 500            # for a 2 vCPU / 4 GB instance
MAX_SERVER_UTILISATION = 0.60   # headroom for spikes and failures
MIN_SERVERS = 2                 # avoids a single point of failure

# --- Database (single Postgres primary) ---
DB_MAX_READ_QPS = 5_000
DB_MAX_WRITE_QPS = 1_000
DB_UTILISATION_LIMIT = 0.70
DB_SINGLE_NODE_STORAGE_GB = 1_000   # rough comfortable size for one Postgres node

# --- Database redundancy ---
DB_MIN_REPLICAS = 1             # at least one replica, so the DB isn't a single point of failure

# --- Cache ---
CACHE_READ_RATIO_THRESHOLD = 70      # recommend cache if reads >= 70%
CACHE_HIT_RATE = 0.80

# --- Queue ---
QUEUE_WRITE_RATIO_THRESHOLD = 20     # recommend queue if writes >= 20%

# --- Pricing (monthly USD) ---
# TODO: fill from official cloud pricing pages, and record the source URL and date.
PRICING = {
    "api_server": None,
    "load_balancer": None,
    "db_primary": None,
    "db_replica": None,
    "cache": None,
    "queue": None,
}