const request = require('supertest');
const app = require('../src/app');
const Business = require('../src/models/Business');

describe('Business Authentication Endpoints', () => {
  const testBusiness = {
    name: 'Test Barber Shop',
    email: 'barber@test.com',
    password: 'password123',
  };

  test('POST /api/auth/register - Should register a new business owner', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send(testBusiness);

    expect(res.statusCode).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.token).toBeDefined();
    expect(res.body.business.name).toBe(testBusiness.name);
    expect(res.body.business.email).toBe(testBusiness.email);
    expect(res.body.business.password).toBeUndefined();

    // Verify it exists in the database
    const dbBusiness = await Business.findOne({ email: testBusiness.email });
    expect(dbBusiness).toBeDefined();
    expect(dbBusiness.name).toBe(testBusiness.name);
  });

  test('POST /api/auth/register - Should fail if email already exists', async () => {
    // Register the business once
    await request(app)
      .post('/api/auth/register')
      .send(testBusiness);

    // Try registering again
    const res = await request(app)
      .post('/api/auth/register')
      .send(testBusiness);

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toContain('already exists');
  });

  test('POST /api/auth/register - Should fail with invalid email or short password', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Invalid Shop',
        email: 'notanemail',
        password: '123',
      });

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.errors).toBeDefined();
  });

  test('POST /api/auth/login - Should login business owner with correct credentials', async () => {
    // Register first
    await request(app)
      .post('/api/auth/register')
      .send(testBusiness);

    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: testBusiness.email,
        password: testBusiness.password,
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.token).toBeDefined();
    expect(res.body.business.email).toBe(testBusiness.email);
  });

  test('POST /api/auth/login - Should fail with wrong password', async () => {
    // Register first
    await request(app)
      .post('/api/auth/register')
      .send(testBusiness);

    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: testBusiness.email,
        password: 'wrongpassword',
      });

    expect(res.statusCode).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toContain('Invalid email or password');
  });

  test('GET /api/auth/me - Should fetch business profile with valid JWT', async () => {
    // Register first to get token
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send(testBusiness);

    const token = registerRes.body.token;

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(meRes.statusCode).toBe(200);
    expect(meRes.body.success).toBe(true);
    expect(meRes.body.business.email).toBe(testBusiness.email);
    expect(meRes.body.business.password).toBeUndefined();
  });

  test('GET /api/auth/me - Should fail without authorization header', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.statusCode).toBe(401);
    expect(res.body.success).toBe(false);
  });
});
