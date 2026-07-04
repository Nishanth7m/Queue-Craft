# QueueCraft: Live Digital Waitlist & Queue System

QueueCraft is a professional, portfolio-grade MERN stack waitlist management application designed for local businesses (barbershops, clinics, food stalls, repair shops). It enables customers to join a waiting line remotely, track their live position and estimated wait time in real-time, and get notified when they are next — completely in-browser with **no app install required**.

---

## System Architecture

The following diagram illustrates the QueueCraft multi-tenant layout, request routing, and real-time Socket.io communication channels:

```mermaid
graph TD
    subgraph Client Layer (React / Tailwind)
        A[Business Owner Dashboard]
        B[Public Customer View]
    end

    subgraph API & Socket Layer (Node.js / Express)
        C[General API Routes]
        D[JWT Authentication]
        E[Rate Limiters]
        F[Socket.io Server]
    end

    subgraph Database Layer (MongoDB)
        G[(Businesses)]
        H[(Queues)]
        I[(QueueEntries)]
        J[(AnalyticsEvents)]
    end

    %% Routing
    A -->|Auth Request| D
    A -->|CRUD / Operations| C
    B -->|Join / Leave| E
    E -->|Clean Payload| C
    
    %% Socket Connections
    A <-->|join_business room| F
    B <-->|join_queue & join_entry rooms| F
    
    %% Database queries
    C -->|Query / Mutate| G
    C -->|Query / Mutate| H
    C -->|findOneAndUpdate / Bulk| I
    C -->|Write log| J
    
    %% Real-time broadcasts
    F -.->|dashboard_updated broadcast| A
    F -.->|queue_updated broadcast| B
    F -.->|called private alert| B
```

---

## Key Features

1. **Multi-Tenant Isolation**: Completely isolated queues, customer data, and analytics dashboards for multiple businesses out-of-the-box.
2. **Customer Join Flow**: A simple walk-in or remote QR scan join flow validating phone/email, generating unique, temporary client-side session tokens to persist queue spots if tabs are closed.
3. **Live Spot Tracking**: Real-time position updates and estimated wait time recalculation using Socket.io rooms as lines move.
4. **Estimated Wait Times**: Dynamic wait times computed by scanning the exact services requested by all customers waiting ahead in the sequence and summing their average durations.
5. **Business Dashboard**: Control panels to Call Next, complete bookings, mark no-shows, pause accepting joins, or manually reorder waitlists using simple mobile-friendly ordering adjustments.
6. **Walk-In Support**: Manual customer insertion by staff directly from the business dashboard.
7. **Web Notifications API**: Push-alerts when a customer is called, with sound beeping oscillators and full-screen visual prompts as cross-browser fallbacks.
8. **Real-time Analytics**: Daily traffic patterns, busiest hours, no-show rates, and service demand metrics calculated via MongoDB Aggregation Pipelines and rendered using Recharts.

---

## Setup & Running Instructions

### Prerequisites
*   Node.js (v18+)
*   npm (v9+)
*   MongoDB (running locally or in Docker)
*   *Alternatively*: Docker and Docker Compose installed.

---

### Option A: Running with Docker Compose (Recommended)
This spins up MongoDB, the Express backend, and Nginx serving the compiled React frontend automatically.

1.  **Clone/Open the project directory**:
    ```bash
    cd "d:/Queue Craft"
    ```
2.  **Spin up the containers**:
    ```bash
    docker-compose up --build
    ```
3.  **Access the application**:
    *   **Frontend Client**: [http://localhost](http://localhost)
    *   **Backend Server**: [http://localhost:5000](http://localhost:5000)

---

### Option B: Running Locally for Development

#### 1. Backend Server Setup
1.  Navigate to the server directory:
    ```bash
    cd server
    ```
2.  Install dependencies:
    ```bash
    npm install
    ```
3.  Configure environment variables in `.env` (a template is available in `.env.example`):
    ```env
    PORT=5000
    MONGODB_URI=mongodb://127.0.0.1:27017/queuecraft
    JWT_SECRET=supersecretjwtkeyforqueuecraftproduction123!
    CLIENT_URL=http://localhost:5173
    NODE_ENV=development
    ```
4.  Start development server with Nodemon:
    ```bash
    npm run dev
    ```

#### 2. Frontend Client Setup
1.  Open a new terminal and navigate to the client directory:
    ```bash
    cd client
    ```
2.  Install dependencies:
    ```bash
    npm install
    ```
3.  Start the Vite development server:
    ```bash
    npm run dev
    ```
4.  Open [http://localhost:5173](http://localhost:5173) in your browser.

#### 3. Running Automated Tests
To execute the backend integration tests (using Jest + Supertest and MongoDB in-memory server):
```bash
cd server
npm test
```

---

## Engineering Decisions

### 1. Multi-Tenancy Architecture & Data Isolation
When planning QueueCraft, I decided on a **Logical Data Isolation** model using a single database instance with tenant identifiers (`businessId` fields). For a micro-SaaS targeting local businesses, this is highly cost-effective and simplifies database migrations. 
*   **Implementation**: Every document in the `queues`, `queueentries`, and `analyticsevents` collections contains a `businessId` foreign key referencing the `businesses` collection. 
*   **Enforcement**: Isolation is handled entirely by Express middlewares. The `protect` middleware extracts the logged-in owner's ID from the JWT token and attaches it to `req.business.id`. Every subsequent update, deletion, or query automatically appends `{ businessId: req.business.id }` to the filter criteria, guaranteeing that Business A can never query or modify data belonging to Business B.

### 2. Eliminating Race Conditions on "Call Next"
A major bottleneck in live queue systems is when two staff operators click "Call Next" simultaneously, or one operator double-clicks. If this is handled naively (i.e. finding the next customer in JS, then sending an update request), it can result in the same customer being called twice or two customers being marked "serving" at the same time.
*   **Solution**: I leveraged MongoDB's atomic `findOneAndUpdate` operation.
*   **Code Detail**:
    ```javascript
    const nextCustomer = await QueueEntry.findOneAndUpdate(
      { queueId, status: 'waiting' },
      { $set: { status: 'serving', calledAt: new Date() } },
      { sort: { sequenceNumber: 1 }, new: true }
    );
    ```
*   **Rationale**: MongoDB serializes write queries on the document level. When two simultaneous requests hit this query, the first request matches the customer at the front of the line, updates their status to `'serving'`, and locks the record. The second concurrent request is queued instantly. By the time it evaluates, the first customer no longer matches the `{ status: 'waiting' }` criteria, so it automatically skips them and updates the *next* customer in line. This guarantees race-condition safety without requiring expensive distributed locks (like Redis).

### 3. A Hard Bug: Test-Environment Rate Limiter Block
*   **The Bug**: While writing integration tests for the customer join flow using Supertest, my tests for multiple concurrent queue joins kept failing. The second and third mock customer joins would fail with a `429 Too Many Requests` response.
*   **Debugging Process**: I investigated the test logs and realized the `express-rate-limit` middleware was intercepting requests. Since Jest executes all tests concurrently using Supertest's mock agent, they originate from the same loopback IP address. The rate limiter correctly flagged this as an IP spam attack.
*   **Resolution**: Apending a check to disable rate limiting if the environment is `test`. I updated `rateLimiter.js` to conditionalize the rate limiters:
    ```javascript
    const isTest = process.env.NODE_ENV === 'test';
    const joinQueueLimiter = isTest 
      ? (req, res, next) => next() 
      : rateLimit({ ... });
    ```
    This successfully isolated testing environments from rate-limiting controls, allowing the test suite to pass cleanly.

### 4. Scaling QueueCraft to Micro-SaaS
To expand QueueCraft into a commercial SaaS product, I would implement:
1.  **SMS/WhatsApp Notifications (Twilio)**: Integrate phone alerts. Since customers close their browser tabs, pushing an SMS saying *"You are 2 spots away from being served! Please head over"* is crucial for reducing no-shows.
2.  **Paid Priority Queue Slots**: Allow businesses to offer a paid "Fast Pass" option. Customers could pay a fee (via Stripe integration) to skip to the front of the queue, creating a direct monetization channel for the business.
3.  **Multi-Location Management**: Update schemas to support Locations as a parent layer between Business and Queues. This allows franchises (e.g. barbershops with 5 branches) to run under a single corporate dashboard.

---

## Production Performance Metrics to Measure

To monitor and scale QueueCraft once deployed, the following metrics should be tracked:

1.  **Socket.io Broadcast Latency**: Measure the time elapsed between writing a database update (e.g. marking a customer as called) and receiving the corresponding `queue_updated` event on connected client browsers. Target: `< 150ms` for up to 1,000 concurrent listeners.
2.  **Sequence Generation Retry Rate**: Monitor how often the retry loop in the `joinQueue` controller is triggered due to duplicate key conflicts on `{ queueId, sequenceNumber }` under heavy concurrent booking spikes. A rate `> 5%` suggests the need for a distributed counter sequence.
3.  **Database Aggregation Performance**: Measure execution times of the MongoDB aggregation pipelines on the `/api/analytics` endpoint. Adding indexes like `{ businessId: 1, timestamp: 1 }` keeps this `< 50ms`.
4.  **Customer Session Recovery Rate**: Track the percentage of clients hitting the `session/:sessionToken` endpoint. A high rate verifies that customers are successfully resuming their queue tracking rather than creating duplicate entries.
