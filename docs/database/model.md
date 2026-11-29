# Data model

```mermaid
erDiagram
  SECTOR ||--o{ POOL : contains
  CATEGORY ||--o{ PRODUCT : classifies
  PRODUCT ||--o{ POOL : locked_offer
  USER ||--o{ ORDER : pledges
  USER ||--o{ SESSION : authenticates
  POOL ||--o{ ORDER : aggregates
  POOL ||--o| PURCHASE_ORDER : allocates
  PURCHASE_ORDER }o--|| SUPPLIER : assigned
  SUPPLIER ||--o{ STOCK : offers
  PRODUCT ||--o{ STOCK : catalogued
  POOL ||--o| INSPECTION : inspected
  ORDER ||--o{ LEDGER_ENTRY : posts
  ORDER ||--o{ DISPUTE : may_raise
  POOL ||--o{ AUDIT : records
  AUDIT ||--o| OUTBOX : dispatches
  USER ||--o{ NOTIFICATION : receives
```

The Prisma schema defines field types, defaults, relationships and indexes. The SQL migrations add PostGIS geography, immutable price terms and posting and audit constraints. The order holds the escrow state and private handover verification material. The ledger stores balanced signed postings. Redis holds expiring challenges, rate limits, lifecycle jobs and event subscriptions. See the separate feature dictionary for machine learning fields.
