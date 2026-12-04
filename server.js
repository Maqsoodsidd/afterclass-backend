const express = require('express');
const { MongoClient } = require('mongodb');

const app = express();
const port = process.env.PORT || 3000;

// To Log incoming requests
app.use(function (req, res, next) {
    console.log(new Date(), req.method, req.url);
    next();
});

app.use(function (req, res, next) {
    // Allowing requests from the frontend
    res.set('Access-Control-Allow-Origin', 'http://127.0.0.1:5500');
    res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        return res.sendStatus(204);
    }

    next();
});

app.use(express.json());

app.get('/', function (req, res) {
    res.json({ message: 'AfterClass API is running' });
});

async function startServer() {
    const uri = process.env.MONGODB_URI;
    const client = new MongoClient(uri);
    await client.connect();

    const db = client.db('afterclass');
    const lessons = db.collection('lesson');
    const orders = db.collection('order');

    app.get('/lessons', async function (req, res) {
        const results = await lessons.find({}).sort({ id: 1 }).toArray();
        res.json(results);
    });

    app.post('/orders', async function (req, res) {
        const { name, phone, items } = req.body || {};
        const namePattern = /^[A-Za-z]+( +[A-Za-z]+)*$/;
        const phonePattern = /^[0-9]{8,}$/;
        
        if (typeof name !== 'string' || !namePattern.test(name.trim())) {
            return res.status(400).json({ error: 'Invalid name' });
        }

        if (typeof phone !== 'string' || !phonePattern.test(phone)) {
            return res.status(400).json({ error: 'Invalid phone number' });
        }

        const bookings = [];
        for (const item of items) {
            if (!item || !Number.isSafeInteger(item.lessonId) || item.lessonId < 1) {
                return res.status(400).json({ error: 'Invalid lesson ID' });
            }

            if (!Number.isSafeInteger(item.spaces) || item.spaces < 1) {
                return res.status(400).json({ error: 'Invalid number of spaces' });
            }

            bookings.push({ lessonId: item.lessonId, spaces: item.spaces });
        }

        const result = await orders.insertOne({
            name: name.trim(),
            phone: phone,
            items: bookings
        });

        res.status(201).json({ orderId: result.insertedId });
    });

    app.use(function (err, req, res, next) {
        if (err.type === 'entity.parse.failed') {
            return res.status(400).json({ error: 'Invalid JSON' });
        }
        console.error(err.message);
        res.status(500).json({ error: 'Server error' });
    });

    app.listen(port, function () {
        console.log('Connected to Server. AfterClass API listening on port ' + port);
    });
}

startServer().catch(function (error) {
    console.error('Server startup failed:', error.message);
    process.exitCode = 1;
});