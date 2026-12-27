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

# --- Minimum volume before a cache or queue is worth its cost ---
CACHE_MIN_READ_RPS = 500    # below this, one database handles the reads without a cache
QUEUE_MIN_WRITE_RPS = 100   # below this, writes can go straight to the database

# --- Availability model ---
NODE_AVAILABILITY = 0.999       # one server or DB node, assumed
LB_AVAILABILITY = 0.9999        # managed load balancer, assumed

# --- Scoring ---
BOTTLENECK_PENALTY = 30         # points lost per unfixable bottleneck
WRITE_HEADROOM_WARN = 0.5       # warn when writes exceed 50% of DB write capacity
HEADROOM_PENALTY = 10           # points lost when write headroom is thin

# --- Pricing (monthly USD) ---
PRICING_REGION = "us-east-1"
PRICING_AS_OF = "2026-12"
PRICING = {
    "api_server": 30.37,        # EC2 t3.medium: $0.0416/hr x 730
    "load_balancer": 16.43,     # ALB base: $0.0225/hr x 730 (LCU usage ignored)
    "db_primary": 53.00,        # RDS PostgreSQL db.t3.medium, Single-AZ
    "db_replica": 53.00,        # same instance class as the primary
    "cache": 49.64,             # ElastiCache cache.t3.medium (Valkey): $0.068/hr x 730
    "queue": 210.24,            # Amazon MQ RabbitMQ mq.m5.large single: $0.288/hr x 730
    "storage_per_gb": 0.08,     # EBS gp3, per GB-month (approximation for DB storage)
}

# --- Defaults used when the user's text leaves something out ---
DAILY_ACTIVE_RATIO = 0.20               # 20% of users are active on a given day
REQUESTS_PER_ACTIVE_USER_PER_DAY = 100
PEAK_FACTOR = 5                         # peak traffic vs. the daily average
DEFAULT_READ_RATIO = 80                 # percent of requests that are reads
DEFAULT_STORAGE_GB = 50

# --- Architecture review scoring ---
REVIEW_CRITICAL_PENALTY = 25
REVIEW_WARNING_PENALTY = 10