# Assumptions and Model

All values live in `backend/app/assumptions.py`. They are planning estimates, not
benchmarks. Real systems vary with code efficiency, query patterns and configuration.
Treat results as a rough starting point for capacity planning.

## 1. Application servers

| Constant | Value | Reasoning |
|---|---|---|
| RPS_PER_SERVER | 500 | Rough figure for a lightweight API on a 2 vCPU / 4 GB instance with simple queries. Not benchmarked. |
| MAX_SERVER_UTILISATION | 60% | Keeps headroom for traffic spikes and for losing a server. |
| MIN_SERVERS | 2 | Removes the single point of failure. |

Servers = max( ceil( peak_rps / (500 x 0.60) ), 2 )

## 2. Database (PostgreSQL)

| Constant | Value | Reasoning |
|---|---|---|
| DB_MAX_READ_QPS | 5,000 | Rough ceiling for one mid-size node with indexed queries. |
| DB_MAX_WRITE_QPS | 1,000 | Writes cost more than reads (WAL, indexes, locking). |
| DB_UTILISATION_LIMIT | 70% | Operating above this leaves no room for spikes. |
| DB_MIN_REPLICAS | 1 | At least one replica for redundancy. |
| DB_SINGLE_NODE_STORAGE_GB | 1,000 | Rough size beyond which one node gets hard to manage. |

Replicas = max( ceil( db_read_qps / (5,000 x 0.70) ), 1 )

Simplification: every request is assumed to cause one database query.
Reads are served by replicas and writes go to the single primary, so extra
replicas never fix a write bottleneck.

## 3. Cache and queue

| Constant | Value | Reasoning |
|---|---|---|
| CACHE_READ_RATIO_THRESHOLD | 70% | Caching helps most when traffic is read-heavy. |
| CACHE_HIT_RATE | 80% | Common target for a cache in front of a database. |
| QUEUE_WRITE_RATIO_THRESHOLD | 20% | Write-heavy traffic benefits from async buffering. |

DB read load = read_rps x (1 - hit_rate) when a cache is present.
A queue is also added whenever the user marks async processing as needed.

## 4. Availability model

| Constant | Value |
|---|---|
| NODE_AVAILABILITY | 99.9% per server or database node |
| LB_AVAILABILITY | 99.99% for a managed load balancer |

A tier of n independent nodes is up if at least one node is up:
tier = 1 - (1 - a)^n

Availability = LB x server tier x database tier (primary + replicas).
Assumes failures are independent. Real outages are often correlated
(shared zone, bad deploy), so this overstates real availability.

## 5. Scoring

Scalability score = 100 - 30 per unfixable bottleneck - 10 if write load exceeds
50% of database write capacity (minimum 0). The weights are heuristic, chosen to
rank designs sensibly, not derived from measurements.

## 6. Pricing (us-east-1, on-demand, monthly, 730 hours, checked December 2026)

| Component | Reference | Monthly USD | Source |
|---|---|---|---|
| API server | EC2 t3.medium, $0.0416/hr | 30.37 | https://aws.amazon.com/ec2/pricing/on-demand/ |
| Load balancer | ALB base, $0.0225/hr | 16.43 | https://aws.amazon.com/elasticloadbalancing/pricing/ |
| DB primary / replica | RDS PostgreSQL db.t3.medium, Single-AZ | 53.00 | https://aws.amazon.com/rds/postgresql/pricing/ |
| Cache | ElastiCache cache.t3.medium (Valkey), $0.068/hr | 49.64 | https://aws.amazon.com/elasticache/pricing/ |
| Queue | Amazon MQ RabbitMQ mq.m5.large single instance, $0.288/hr | 210.24 | https://aws.amazon.com/amazon-mq/pricing/ |
| Storage | EBS gp3 | 0.08 per GB-month | https://aws.amazon.com/ebs/pricing/ |

Not included: data transfer, backups, load balancer capacity units, public IPv4
addresses, reserved or spot discounts, monitoring. Database storage is approximated
with the EBS gp3 rate. The queue figure models a managed broker; usage-based
services such as SQS can be much cheaper.

## 7. Known limitations

- One query per request, a fixed requests-per-server figure, a single cache hit rate.
- No horizontal database sharding or multi-region design is modelled.
- Prices change. Re-check the sources before relying on the cost output.