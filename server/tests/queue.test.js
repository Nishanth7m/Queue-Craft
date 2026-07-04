const request = require('supertest');
const app = require('../src/app');
const Business = require('../src/models/Business');
const Queue = require('../src/models/Queue');
const QueueEntry = require('../src/models/QueueEntry');

describe('Queue Management & Customer Flow Endpoints', () => {
  let token;
  let businessId;
  let queueId;

  const testBusiness = {
    name: 'Salon Owner',
    email: 'salon@test.com',
    password: 'password123',
  };

  const testQueue = {
    name: 'Express Haircut Line',
    serviceTypes: [
      { name: 'Standard Haircut', avgDuration: 15 },
      { name: 'Color Treatment', avgDuration: 45 },
    ],
    settings: {
      isOpen: true,
      openTime: '09:00',
      closeTime: '18:00',
    },
  };

  beforeEach(async () => {
    // Register business and get token
    const authRes = await request(app)
      .post('/api/auth/register')
      .send(testBusiness);
    
    token = authRes.body.token;
    businessId = authRes.body.business.id;

    // Create a queue for testing
    const queueRes = await request(app)
      .post('/api/queues')
      .set('Authorization', `Bearer ${token}`)
      .send(testQueue);
    
    queueId = queueRes.body.queue._id;
  });

  describe('Queue CRUD Operations', () => {
    test('POST /api/queues - Create Queue', async () => {
      const res = await request(app)
        .post('/api/queues')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'VIP Barber Line',
          serviceTypes: [{ name: 'Shave', avgDuration: 10 }],
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.queue.name).toBe('VIP Barber Line');
    });

    test('GET /api/queues - Fetch Business Queues', async () => {
      const res = await request(app)
        .get('/api/queues')
        .set('Authorization', `Bearer ${token}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.queues.length).toBe(1);
    });

    test('PUT /api/queues/:id - Update Queue Settings (e.g. Pause)', async () => {
      const res = await request(app)
        .put(`/api/queues/${queueId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          settings: { isOpen: false },
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.queue.settings.isOpen).toBe(false);
    });
  });

  describe('Customer Join & Leave Flow', () => {
    test('POST /api/customers/join - Should let customer join queue and assign sequence number', async () => {
      const customer = {
        queueId,
        name: 'Alice Cooper',
        contact: 'alice@test.com',
        serviceType: 'Standard Haircut',
      };

      const res = await request(app)
        .post('/api/customers/join')
        .send(customer);

      expect(res.statusCode).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.entry.name).toBe('Alice Cooper');
      expect(res.body.entry.sequenceNumber).toBe(1);
      expect(res.body.sessionToken).toBeDefined();

      // Check second customer
      const res2 = await request(app)
        .post('/api/customers/join')
        .send({
          queueId,
          name: 'Bob Marley',
          contact: 'bob@test.com',
          serviceType: 'Color Treatment',
        });
      
      expect(res2.body.entry.sequenceNumber).toBe(2);
    });

    test('POST /api/customers/join - Should NOT allow joining when queue is closed', async () => {
      // Pause queue
      await request(app)
        .put(`/api/queues/${queueId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ settings: { isOpen: false } });

      const res = await request(app)
        .post('/api/customers/join')
        .send({
          queueId,
          name: 'Charlie',
          contact: 'charlie@test.com',
          serviceType: 'Standard Haircut',
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('closed');
    });

    test('POST /api/customers/join - Rejoining customer should return existing active entry, not duplicate', async () => {
      const customer = {
        queueId,
        name: 'Alice Cooper',
        contact: 'alice@test.com',
        serviceType: 'Standard Haircut',
      };

      const res1 = await request(app).post('/api/customers/join').send(customer);
      const res2 = await request(app).post('/api/customers/join').send(customer);

      expect(res2.statusCode).toBe(200);
      expect(res2.body.message).toContain('already in the queue');
      expect(res2.body.entry._id).toBe(res1.body.entry._id);

      const count = await QueueEntry.countDocuments({ queueId });
      expect(count).toBe(1); // Only 1 entry was ever created
    });

    test('GET /api/customers/session/:sessionToken - Should calculate correct position and wait time', async () => {
      // Customer 1: Standard Haircut (15 mins)
      const res1 = await request(app).post('/api/customers/join').send({
        queueId,
        name: 'Alice',
        contact: 'alice@test.com',
        serviceType: 'Standard Haircut',
      });

      // Customer 2: Color Treatment (45 mins)
      const res2 = await request(app).post('/api/customers/join').send({
        queueId,
        name: 'Bob',
        contact: 'bob@test.com',
        serviceType: 'Color Treatment',
      });

      // Customer 3: Standard Haircut (15 mins)
      const res3 = await request(app).post('/api/customers/join').send({
        queueId,
        name: 'Charlie',
        contact: 'charlie@test.com',
        serviceType: 'Standard Haircut',
      });

      // Fetch Customer 3's state
      const stateRes = await request(app)
        .get(`/api/customers/session/${res3.body.sessionToken}`);

      expect(stateRes.statusCode).toBe(200);
      expect(stateRes.body.position).toBe(2); // Alice and Bob ahead of Charlie
      expect(stateRes.body.estWaitTime).toBe(60); // Alice (15 mins) + Bob (45 mins) = 60 minutes
    });

    test('POST /api/customers/leave/:sessionToken - Customer leaves queue voluntarily', async () => {
      const joinRes = await request(app).post('/api/customers/join').send({
        queueId,
        name: 'Alice',
        contact: 'alice@test.com',
        serviceType: 'Standard Haircut',
      });

      const sessionToken = joinRes.body.sessionToken;

      const leaveRes = await request(app).post(`/api/customers/leave/${sessionToken}`);
      expect(leaveRes.statusCode).toBe(200);

      // Verify status is changed
      const dbEntry = await QueueEntry.findById(joinRes.body.entry._id);
      expect(dbEntry.status).toBe('left');
    });
  });

  describe('Race Condition - Calling Next Customer', () => {
    test('Simultaneous Call Next calls should serve distinct customers', async () => {
      // Add 3 customers
      await request(app).post('/api/customers/join').send({
        queueId, name: 'Alice', contact: 'alice@test.com', serviceType: 'Standard Haircut',
      });
      await request(app).post('/api/customers/join').send({
        queueId, name: 'Bob', contact: 'bob@test.com', serviceType: 'Standard Haircut',
      });
      await request(app).post('/api/customers/join').send({
        queueId, name: 'Charlie', contact: 'charlie@test.com', serviceType: 'Standard Haircut',
      });

      // Business owners clicks "Call Next" twice simultaneously
      const [res1, res2] = await Promise.all([
        request(app).post(`/api/customers/queue/${queueId}/next`).set('Authorization', `Bearer ${token}`),
        request(app).post(`/api/customers/queue/${queueId}/next`).set('Authorization', `Bearer ${token}`),
      ]);

      expect(res1.statusCode).toBe(200);
      expect(res2.statusCode).toBe(200);

      const customer1Id = res1.body.entry ? res1.body.entry._id : null;
      const customer2Id = res2.body.entry ? res2.body.entry._id : null;

      expect(customer1Id).not.toBeNull();
      expect(customer2Id).not.toBeNull();
      
      // They MUST be different customers (e.g. Alice and Bob)
      expect(customer1Id).not.toBe(customer2Id);

      // Double check their sequence numbers are 1 and 2
      const servedEntries = await QueueEntry.find({ queueId, status: 'serving' }).sort({ sequenceNumber: 1 });
      expect(servedEntries.length).toBe(2);
      expect(servedEntries[0].name).toBe('Alice');
      expect(servedEntries[1].name).toBe('Bob');
    });
  });
});
